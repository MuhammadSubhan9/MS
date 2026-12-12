(() => {
  const main = document.querySelector('#main');
  if (!main || !window.Path2D?.prototype.roundRect) return;

  const forcedColors = matchMedia('(forced-colors: active)');
  const ribbon = document.createElement('div');
  const canvas = document.createElement('canvas');
  const opening = document.createElement('div');
  const light = document.createElement('div');
  const refraction = document.createElement('div');
  const refractionWidth = 144;
  const refractionHeight = 52;
  const paint = canvas.getContext('2d');
  if (!paint) return;
  ribbon.className = 'selection-ribbon';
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
  ribbon.append(canvas, opening);

  const tones = {
    wine: {
      rim: ['#f0ceb0', '#ae7980', '#744252', '#3e222e'],
      face: ['#fff3de9e', '#fff3de53', '#e7b7a01e', '#6e3b4700', '#371b2724', '#2f182a72'],
      glow: '#65354557',
    },
    amber: {
      rim: ['#fff1d1', '#f7dfb7', '#b48b60', '#775035'],
      face: ['#fffdf3e0', '#fff8e48a', '#fff3db26', '#c5996700', '#97613a2d', '#5f361a71'],
      glow: '#3f231b54',
    },
  };
  let frame = 0;
  let geometry;
  let needsGeometry = false;
  let drag;
  let supportsRefraction;

  function installRefraction() {
    if (!/\b(?:Chrome|Chromium|HeadlessChrome)\//.test(navigator.userAgent) ||
        !CSS.supports('backdrop-filter', 'url(#portfolio-selection-refraction)')) return false;
    const map = document.createElement('canvas');
    map.width = refractionWidth;
    map.height = refractionHeight;
    const context = map.getContext('2d');
    if (!context) return false;
    const pixels = context.createImageData(refractionWidth, refractionHeight);
    // The curved lip is strongest under the pointer and flattens at either end.
    for (let y = 0; y < refractionHeight; y++) {
      const vertical = (y + .5) * 2 / refractionHeight - 1;
      const bevel = Math.sign(vertical) * Math.max(0, 1 - ((Math.abs(vertical) - .59) / .42) ** 2) ** 2;
      for (let x = 0; x < refractionWidth; x++) {
        const horizontal = (x + .5) * 2 / refractionWidth - 1;
        const curve = (1 - horizontal * horizontal) ** 2;
        const offset = (y * refractionWidth + x) * 4;
        pixels.data[offset] = 128 - horizontal * Math.abs(bevel) * curve * 26;
        pixels.data[offset + 1] = 128 - bevel * curve * 114;
        pixels.data[offset + 3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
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
      element('feImage', { href: map.toDataURL(), width: refractionWidth, height: refractionHeight,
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

      const tone = getComputedStyle(node.parentElement).getPropertyValue('--selection-glass').trim();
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

  function ramp(ctx, x, y, colors) {
    const gradient = ctx.createLinearGradient(0, 0, x, y);
    colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
    return gradient;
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
    const scale = Math.min(devicePixelRatio || 1, 2);
    const paths = Object.entries(tones).map(([tone, palette]) => {
      const inner = new Path2D();
      const outer = new Path2D();
      for (const box of lines.filter(box => (box.tone === 'amber' ? 'amber' : 'wine') === tone)) {
        const x = box.left - left;
        const y = box.top - top;
        const w = box.right - box.left;
        const h = box.bottom - box.top;
        inner.rect(x, y, w, h);
        outer.roundRect(x - 2.5, y - 4, w + 5, h + 8, 4.5);
      }
      return { inner, outer, palette };
    });

    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    Object.assign(ribbon.style, {
      width: width + 'px', height: height + 'px',
      transform: 'translate3d(' + left + 'px,' + top + 'px,0)',
    });
    paint.setTransform(scale, 0, 0, scale, 0, 0);
    paint.shadowBlur = 9 * scale;
    for (const { outer, palette } of paths) {
      paint.shadowColor = palette.glow;
      paint.fillStyle = ramp(paint, width * 0.24, height, palette.rim);
      paint.fill(outer);
    }
    paint.shadowBlur = 0;
    paint.globalCompositeOperation = 'destination-out';
    paint.fillStyle = '#000';
    for (const { inner } of paths) paint.fill(inner);
    paint.globalCompositeOperation = 'source-over';
    for (const box of lines) {
      const y = box.top - top;
      const h = box.bottom - box.top;
      const materials = tones[box.tone] || tones.wine;
      const face = paint.createLinearGradient(0, y, 0, y + h);
      [0, .09, .23, .48, .82, 1].forEach((stop, index) => face.addColorStop(stop, materials.face[index]));
      paint.fillStyle = face;
      paint.fillRect(box.left - left, y, box.right - box.left, h);
    }
    return { left, top, lines };
  }

  function updateGeometry() {
    const selection = document.getSelection();
    const visible = !forcedColors.matches && selection?.rangeCount === 1 && !selection.isCollapsed &&
      main.contains(selection.anchorNode) && main.contains(selection.focusNode) &&
      !document.activeElement?.closest('input, textarea, [contenteditable]:not([contenteditable="false"])');
    const lines = visible ? visibleLines(selection.getRangeAt(0)) : [];
    geometry = lines.length ? build(lines) : null;
    if (geometry && !ribbon.isConnected) document.body.append(ribbon);
    ribbon.hidden = !geometry;
  }

  function clearRefraction() {
    ribbon.removeAttribute('data-dragging');
    refraction.hidden = true;
  }

  function drawEdge() {
    if (!drag || !geometry) {
      clearRefraction();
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
      return;
    }

    const center = (closest.top + closest.bottom) / 2;
    opening.style.clipPath = bevelPath(closest, x, geometry.left, geometry.top, 2.7);
    light.style.transform = 'translate3d(' + (x - geometry.left - 88) + 'px,' +
      (center - geometry.top - 40) + 'px,0)';
    ribbon.toggleAttribute('data-dragging', Boolean(opening.style.clipPath));
    supportsRefraction ??= installRefraction();
    if (!supportsRefraction) return;
    const left = x - refractionWidth / 2;
    const top = center - refractionHeight / 2;
    refraction.style.clipPath = bevelPath(closest, x, left, top, 0);
    refraction.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
    refraction.hidden = false;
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
      schedule(false);
    }
  }

  main.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.pointerType === 'touch' ||
        !(event.target instanceof Element) || event.target.closest('input, textarea, button, [contenteditable]')) return;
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
})();
