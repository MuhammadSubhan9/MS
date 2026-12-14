(() => {
  const card = document.querySelector('main.card');
  const main = document.querySelector('#main') || card;
  if (!main) return;

  const forcedColors = matchMedia('(forced-colors: active)');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const ribbon = document.createElement('div');
  const strips = document.createElement('div');
  const opening = document.createElement('div');
  const light = document.createElement('div');
  const refraction = document.createElement('div');
  const refractionWidth = 144;
  const refractionHeight = 52;
  ribbon.className = 'selection-ribbon';
  const foilTip = card ? document.createElement('span') : null;
  if (foilTip) {
    ribbon.classList.add('selection-ribbon--gilt');
    foilTip.className = 'selection-foil-tip';
    if (typeof ribbon.showPopover === 'function') ribbon.setAttribute('popover', 'manual');
  }
  opening.className = 'selection-ribbon-opening';
  light.className = 'selection-ribbon-light';
  refraction.className = 'selection-refraction';
  ribbon.setAttribute('aria-hidden', 'true');
  refraction.setAttribute('aria-hidden', 'true');
  ribbon.hidden = true;
  refraction.hidden = true;
  refraction.style.width = refractionWidth + 'px';
  refraction.style.height = refractionHeight + 'px';
  opening.append(light);
  ribbon.append(strips, opening);
  if (foilTip) ribbon.append(foilTip);
  let frame = 0;
  let geometry;
  let needsGeometry = false;
  let drag;
  let supportsRefraction;
  let refractionTooSlow = false;
  let frameCheck = 0;
  let previousFrame = 0;
  let missedFrames = 0;
  let resumeRefraction = 0;
  const surfaceTones = new WeakMap();

  function installRefraction() {
    if (!/\b(?:Chrome|Chromium|HeadlessChrome)\//.test(navigator.userAgent) ||
        !CSS.supports('backdrop-filter', 'url(#portfolio-selection-refraction)')) return false;
    const ns = 'http://www.w3.org/2000/svg';
    function element(tag, attributes) {
      const node = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      return node;
    }
    const svg = element('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
    svg.style.position = 'absolute';
    const filter = element('filter', { id: 'portfolio-selection-refraction', x: '0%', y: '0%',
      width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' });
    filter.append(
      element('feImage', { href: '/images/selection-refraction.png', width: refractionWidth, height: refractionHeight,
        preserveAspectRatio: 'none', result: 'refraction-map' }),
      element('feDisplacementMap', { in: 'SourceGraphic', in2: 'refraction-map',
        scale: 13, xChannelSelector: 'R', yChannelSelector: 'G' }),
    );
    svg.append(filter);
    document.body.append(svg, refraction);
    return true;
  }

  function visibleLines(range) {
    const fragments = [];
    const textRange = document.createRange();
    function collect(node) {
      const start = node === range.startContainer ? range.startOffset : 0;
      const end = node === range.endContainer ? range.endOffset : node.length;
      if (start >= end) return;
      textRange.setStart(node, start);
      textRange.setEnd(node, end);
      const boxes = [...textRange.getClientRects()].filter(box => box.width > 0.5 &&
        box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth);
      if (!boxes.length) return;

      const parent = node.parentElement;
      let tone = surfaceTones.get(parent);
      if (!tone) {
        tone = getComputedStyle(parent).getPropertyValue('--selection-glass').trim() || 'wine';
        surfaceTones.set(parent, tone);
      }
      for (const { left, top, right, bottom } of boxes) {
        fragments.push({ left: Math.max(0, left), top: Math.max(0, top),
          right: Math.min(innerWidth, right), bottom: Math.min(innerHeight, bottom), tone });
      }
    }

    const root = range.commonAncestorContainer;
    if (root.nodeType === Node.TEXT_NODE) collect(root);
    else {
      // Measure text runs so selecting a whole paragraph does not light up its empty margins.
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!range.intersectsNode(node)) return NodeFilter.FILTER_REJECT;
          return node.nodeType === Node.TEXT_NODE ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        },
      });
      for (let node = walker.nextNode(); node; node = walker.nextNode()) collect(node);
    }

    const lines = [];
    for (const box of fragments.sort((a, b) => a.top - b.top || a.left - b.left)) {
      const line = lines.at(-1);
      if (line?.tone === box.tone && Math.abs(line.top - box.top) < 2 &&
          Math.abs(line.bottom - box.bottom) < 2 &&
          box.left <= line.right + 2 && box.right >= line.left - 2) {
        line.left = Math.min(line.left, box.left);
        line.right = Math.max(line.right, box.right);
      } else lines.push(box);
    }
    return lines;
  }

  function bevelPath(line, pointerX, left, top, depth) {
    const start = Math.max(line.left, pointerX - 81) - left;
    const end = Math.min(line.right, pointerX + 81) - left;
    const focus = Math.max(start, Math.min(end, pointerX - left));
    const upper = line.top - top;
    const lower = line.bottom - top;
    const lift = Math.min(5, (end - start) * .2);
    // The crest stays attached to the selected line and tapers into its resting edge.
    const crown = 'M ' + start + ' ' + (upper - 1) +
      ' Q ' + focus + ' ' + (upper - 4 - lift) + ' ' + end + ' ' + (upper - 1) +
      ' L ' + end + ' ' + (upper + depth) + ' H ' + start + ' Z';
    const heel = 'M ' + start + ' ' + (lower - depth) + ' H ' + end +
      ' L ' + end + ' ' + (lower + 1) + ' Q ' + focus + ' ' + (lower + 3 + lift) +
      ' ' + start + ' ' + (lower + 1) + ' Z';
    return 'path("' + crown + ' ' + heel + '")';
  }

  function build(lines) {
    const left = Math.max(0, Math.floor(Math.min(...lines.map(box => box.left)) - 12));
    const top = Math.max(0, Math.floor(Math.min(...lines.map(box => box.top)) - 12));
    const width = Math.min(innerWidth, Math.ceil(Math.max(...lines.map(box => box.right))) + 12) - left;
    const height = Math.min(innerHeight, Math.ceil(Math.max(...lines.map(box => box.bottom))) + 12) - top;
    Object.assign(ribbon.style, {
      width: width + 'px', height: height + 'px',
      transform: 'translate3d(' + left + 'px,' + top + 'px,0)',
    });
    lines.forEach((box, index) => {
      let strip = strips.children[index];
      if (!strip) {
        strip = document.createElement('span');
        strip.className = 'selection-ribbon-strip';
        strips.append(strip);
      }
      const width = box.right - box.left + 'px';
      const height = box.bottom - box.top + 'px';
      const transform = 'translate3d(' + (box.left - left) + 'px,' + (box.top - top) + 'px,0px)';
      if (strip.style.width !== width) strip.style.width = width;
      if (strip.style.height !== height) strip.style.height = height;
      if (strip.style.transform !== transform) strip.style.transform = transform;
      if (strip.dataset.tone !== box.tone) strip.dataset.tone = box.tone;
    });
    while (strips.children.length > lines.length) strips.lastElementChild.remove();
    return { left, top, lines };
  }

  function updateGeometry() {
    const selection = document.getSelection();
    const dialog = card ? selection?.anchorNode?.parentElement?.closest('.card-dialog[open]') : null;
    const surface = dialog || main;
    const visible = !forcedColors.matches && selection?.rangeCount === 1 && !selection.isCollapsed &&
      surface.contains(selection.anchorNode) && surface.contains(selection.focusNode) &&
      (!dialog || ribbon.hasAttribute('popover')) &&
      !document.activeElement?.closest('input, textarea, [contenteditable]:not([contenteditable="false"])');
    const range = visible ? selection.getRangeAt(0) : null;
    const lines = range ? visibleLines(range) : [];
    geometry = lines.length ? build(lines) : null;

    if (!geometry) {
      if (ribbon.hasAttribute('popover') && ribbon.matches(':popover-open')) ribbon.hidePopover();
      ribbon.hidden = true;
      return;
    }

    const parent = dialog || document.body;
    if (ribbon.parentNode !== parent) parent.append(ribbon);
    ribbon.hidden = false;
    if (ribbon.hasAttribute('popover') && !ribbon.matches(':popover-open')) ribbon.showPopover();

    if (foilTip) {
      const backward = selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset;
      const line = backward ? lines[0] : lines.at(-1);
      geometry.rest = { line, x: backward ? line.left : line.right };
    }
  }

  function pauseRefraction() {
    refraction.hidden = true;
    cancelAnimationFrame(frameCheck);
    frameCheck = previousFrame = missedFrames = 0;
  }

  function clearRefraction() {
    ribbon.removeAttribute('data-dragging');
    pauseRefraction();
  }

  function checkFrameBudget(now) {
    const gap = previousFrame ? now - previousFrame : 0;
    previousFrame = now;
    missedFrames = gap > 23 ? missedFrames + 1 : Math.max(0, missedFrames - .25);
    if (gap > 48 || missedFrames >= 2) {
      // Keep the moving glass edge if live backdrop sampling misses the display cadence.
      refractionTooSlow = true;
      refraction.hidden = true;
      frameCheck = 0;
      return;
    }
    frameCheck = requestAnimationFrame(checkFrameBudget);
  }

  function drawEdge() {
    if (!drag || !geometry || (card && reduceMotion.matches)) {
      clearRefraction();
      if (geometry?.rest) placeFoilTip(geometry.rest.line, geometry.rest.x);
      return;
    }

    const { x, y } = drag;
    let distance = Infinity;
    let closest;
    for (const line of geometry.lines) {
      const dx = Math.max(line.left - x, 0, x - line.right);
      const dy = Math.max(line.top - y, 0, y - line.bottom);
      const squared = dx * dx + dy * dy;
      if (squared < distance) {
        distance = squared;
        closest = line;
      }
    }
    if (distance > 55 * 55) {
      clearRefraction();
      if (geometry.rest) placeFoilTip(geometry.rest.line, geometry.rest.x);
      return;
    }

    const center = (closest.top + closest.bottom) / 2;
    opening.style.clipPath = bevelPath(closest, x, geometry.left, geometry.top, 2.7);
    light.style.transform = 'translate3d(' + (x - geometry.left - 88) + 'px,' +
      (center - geometry.top - 40) + 'px,0)';
    ribbon.toggleAttribute('data-dragging', Boolean(opening.style.clipPath));
    if (foilTip) placeFoilTip(closest, x);
    if (!supportsRefraction || refractionTooSlow || drag.moving) return;
    const left = x - refractionWidth / 2;
    const top = center - refractionHeight / 2;
    refraction.style.clipPath = bevelPath(closest, x, left, top, 0);
    refraction.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
    refraction.hidden = false;
    if (!frameCheck) frameCheck = requestAnimationFrame(checkFrameBudget);
  }

  function placeFoilTip(line, x) {
    const end = Math.max(line.left, Math.min(line.right, x));
    foilTip.style.transform = 'translate3d(' + (end - geometry.left) + 'px,' +
      (line.bottom - geometry.top + 1) + 'px,0)';
  }

  function schedule(rebuild = true) {
    needsGeometry ||= rebuild;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (needsGeometry) {
        needsGeometry = false;
        updateGeometry();
      }
      drawEdge();
    });
  }

  function stopDrag(event) {
    if (drag && (event.type === 'blur' || event.pointerId === drag.id)) {
      drag = null;
      clearTimeout(resumeRefraction);
      schedule(false);
    }
  }

  (card ? document : main).addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.pointerType === 'touch' ||
        !(event.target instanceof Element) || event.target.closest('input, textarea, button, [contenteditable]')) return;
    if (card && !event.target.closest('main.card:not([inert]), .card-dialog[open]')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, { passive: true });
  window.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!(event.buttons & 1)) {
      stopDrag(event);
      return;
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    // Backdrop sampling waits for a pause in the gesture. The bevel follows every drag frame.
    drag.moving = true;
    if (!refraction.hidden) pauseRefraction();
    clearTimeout(resumeRefraction);
    if (supportsRefraction && !refractionTooSlow) {
      resumeRefraction = setTimeout(() => {
        if (!drag) return;
        drag.moving = false;
        schedule(false);
      }, 200);
    }
    schedule(false);
  }, { passive: true });
  window.addEventListener('pointerup', stopDrag, { capture: true, passive: true });
  window.addEventListener('pointercancel', stopDrag, { capture: true, passive: true });
  window.addEventListener('blur', stopDrag);
  document.addEventListener('selectionchange', () => schedule());
  forcedColors.addEventListener('change', () => schedule());
  document.addEventListener('focusin', () => {
    if (geometry) schedule();
  });
  window.addEventListener('resize', () => schedule());
  window.addEventListener('scroll', () => {
    if (geometry || document.getSelection()?.type === 'Range') schedule();
  }, { capture: true, passive: true });
  if (card) {
    reduceMotion.addEventListener('change', () => schedule());
    return;
  }
  const prepareRefraction = () => {
    if (!forcedColors.matches) supportsRefraction ??= installRefraction();
  };
  if ('requestIdleCallback' in window) requestIdleCallback(prepareRefraction);
  else window.addEventListener('load', prepareRefraction, { once: true });
})();
