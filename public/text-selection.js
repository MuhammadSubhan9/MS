(() => {
  const main = document.querySelector('#main');
  if (!main || !window.Path2D?.prototype.roundRect) return;

  const forcedColors = matchMedia('(forced-colors: active)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const ribbon = document.createElement('div');
  const canvas = document.createElement('canvas');
  const opening = document.createElement('div');
  const light = document.createElement('div');
  const lens = document.createElement('div');
  const lensWidth = 116;
  const lensHeight = 46;
  const paint = canvas.getContext('2d');
  if (!paint) return;
  ribbon.className = 'selection-ribbon';
  opening.className = 'selection-ribbon-opening';
  light.className = 'selection-ribbon-light';
  lens.className = 'selection-lens';
  ribbon.setAttribute('aria-hidden', 'true');
  lens.setAttribute('aria-hidden', 'true');
  ribbon.hidden = true;
  lens.hidden = true;
  opening.append(light);
  ribbon.append(canvas, opening);

  const tones = {
    ink: {
      rim: ['#bea4ff', '#657ee3', '#a654af', '#c87891'],
      wash: ['#836bea22', '#2e52c528', '#926bdb29', '#a646812a'],
      glow: '#4a29a85d',
    },
    gold: {
      rim: ['#fff1b8', '#ffa5c3', '#adc4ff', '#ffe295'],
      wash: ['#fffce21b', '#db58a922', '#486de62b', '#ff9c4023'],
      glow: '#ff9f958c',
    },
  };
  let frame = 0;
  let geometry;
  let needsGeometry = false;
  let drag;

  function installRefraction() {
    if (!/\b(?:Chrome|Chromium|HeadlessChrome)\//.test(navigator.userAgent) ||
        !CSS.supports('backdrop-filter', 'url(#portfolio-selection-refraction)')) return;
    const map = document.createElement('canvas');
    map.width = lensWidth;
    map.height = lensHeight;
    const context = map.getContext('2d');
    if (!context) return;
    const pixels = context.createImageData(lensWidth, lensHeight);
    const radius = lensHeight / 2;
    // A rounded cross-section bends the backdrop most strongly near the rim.
    for (let y = 0; y < lensHeight; y++) {
      for (let x = 0; x < lensWidth; x++) {
        const horizontal = x + .5 - lensWidth / 2;
        const dx = Math.sign(horizontal) * Math.max(0, Math.abs(horizontal) - (lensWidth / 2 - radius));
        const dy = y + .5 - radius;
        const distance = Math.hypot(dx, dy) || 1;
        const edge = distance / radius;
        const bend = edge < 1 ? Math.max(0, 1 - ((edge - .83) / .29) ** 2) ** 2 : 0;
        const offset = (y * lensWidth + x) * 4;
        pixels.data[offset] = 128 - dx / distance * bend * 115;
        pixels.data[offset + 1] = 128 - dy / distance * bend * 115;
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
      element('feImage', { href: map.toDataURL(), width: lensWidth, height: lensHeight,
        preserveAspectRatio: 'none', result: 'refraction-map' }),
      element('feDisplacementMap', { in: 'SourceGraphic', in2: 'refraction-map',
        scale: 18, xChannelSelector: 'R', yChannelSelector: 'G' }),
    );
    svg.append(filter);
    document.body.append(svg);
    lens.setAttribute('data-refraction', '');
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

  function build(lines) {
    const left = Math.max(0, Math.floor(Math.min(...lines.map(box => box.left)) - 12));
    const top = Math.max(0, Math.floor(Math.min(...lines.map(box => box.top)) - 12));
    const width = Math.min(innerWidth, Math.ceil(Math.max(...lines.map(box => box.right))) + 12) - left;
    const height = Math.min(innerHeight, Math.ceil(Math.max(...lines.map(box => box.bottom))) + 12) - top;
    const scale = Math.min(devicePixelRatio || 1, 2);
    const paths = Object.entries(tones).map(([tone, palette]) => {
      const inner = new Path2D();
      const outer = new Path2D();
      for (const box of lines.filter(box => (box.tone === 'gold' ? 'gold' : 'ink') === tone)) {
        const x = box.left - left;
        const y = box.top - top;
        const w = box.right - box.left;
        const h = box.bottom - box.top;
        inner.rect(x, y, w, h);
        outer.roundRect(x - 2.5, y - 2, w + 5, h + 4, 3.5);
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
    paint.shadowBlur = 11 * scale;
    for (const { outer, palette } of paths) {
      paint.shadowColor = palette.glow;
      paint.fillStyle = ramp(paint, width, height * 0.8, palette.rim);
      paint.fill(outer);
    }
    paint.shadowBlur = 0;
    paint.globalCompositeOperation = 'destination-out';
    paint.fillStyle = '#000';
    for (const { inner } of paths) paint.fill(inner);
    paint.globalCompositeOperation = 'source-over';
    for (const { inner, palette } of paths) {
      paint.fillStyle = ramp(paint, width, height * 0.85, palette.wash);
      paint.fill(inner);
    }
    const facet = paint.createLinearGradient(0, height, width * 0.7, 0);
    facet.addColorStop(0, '#fff6e500');
    facet.addColorStop(0.47, '#fff6e508');
    facet.addColorStop(0.48, '#fff6e512');
    facet.addColorStop(0.66, '#b9e4ff08');
    facet.addColorStop(1, '#b9e4ff00');
    paint.fillStyle = facet;
    for (const { inner } of paths) paint.fill(inner);
    // The moving light is clipped to the selected lines.
    const outline = lines.map(box => {
      const x = box.left - left - 1;
      const y = box.top - top - 1;
      const right = box.right - left + 1;
      const bottom = box.bottom - top + 1;
      return 'M ' + x + ' ' + y + ' H ' + right + ' V ' + bottom + ' H ' + x + ' Z';
    }).join(' ');
    opening.style.clipPath = 'path("' + outline + '")';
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

  function drawLens() {
    if (!drag || !geometry) {
      ribbon.removeAttribute('data-dragging');
      lens.hidden = true;
      return;
    }

    const { x, y, speed } = drag;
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
      ribbon.removeAttribute('data-dragging');
      lens.hidden = true;
      return;
    }

    if (!lens.isConnected) {
      installRefraction();
      document.body.append(lens);
    }
    const center = (closest.top + closest.bottom) / 2;
    const lensY = center + Math.max(-7, Math.min(7, (y - center) * .45));
    const stretch = reducedMotion.matches ? 0 : Math.min(.20, speed * .1);
    lens.dataset.tone = closest.tone;
    lens.style.transform = 'translate3d(' + (x - lensWidth / 2) + 'px,' +
      (lensY - lensHeight / 2) + 'px,0) scale(' + (1 + stretch) + ',' + (1 - stretch * .3) + ')';
    light.style.transform = 'translate3d(' + (x - geometry.left - 81) + 'px,' +
      (y - geometry.top - 42) + 'px,0)';
    ribbon.toggleAttribute('data-dragging', Boolean(opening.style.clipPath));
    lens.hidden = false;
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
      drawLens();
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
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, speed: 0 };
  }, { passive: true });
  window.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!(event.buttons & 1)) {
      stopDrag(event);
      return;
    }
    const x = event.clientX;
    const y = event.clientY;
    const speed = Math.hypot(x - drag.x, y - drag.y) / Math.max(event.timeStamp - drag.time, 8);
    Object.assign(drag, { x, y, time: event.timeStamp, speed });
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
  reducedMotion.addEventListener('change', () => schedule(false));
  window.addEventListener('resize', () => schedule());
  window.addEventListener('scroll', () => {
    if (geometry || document.getSelection()?.type === 'Range') schedule();
  }, { capture: true, passive: true });
})();
