(() => {
  const main = document.querySelector('#main');
  if (!main || !window.Path2D?.prototype.roundRect) return;

  const forcedColors = matchMedia('(forced-colors: active)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const ribbon = document.createElement('div');
  const canvas = document.createElement('canvas');
  const opening = document.createElement('div');
  const light = document.createElement('div');
  const paint = canvas.getContext('2d');
  if (!paint) return;
  ribbon.className = 'selection-ribbon';
  opening.className = 'selection-ribbon-opening';
  light.className = 'selection-ribbon-light';
  ribbon.setAttribute('aria-hidden', 'true');
  ribbon.hidden = true;
  opening.append(light);
  ribbon.append(canvas, opening);

  const tones = {
    ink: {
      rim: ['#bea4ff', '#657ee3', '#a654af', '#c87891'],
      wash: ['#7251e941', '#4f58d033', '#6654db3f', '#bb48883b'],
      glow: '#6342c253',
    },
    gold: {
      rim: ['#fff1b8', '#ffa5c3', '#adc4ff', '#ffe295'],
      wash: ['#fffce220', '#db58a92c', '#486de636', '#ff9c402c'],
      glow: '#ff9f958c',
    },
  };
  let frame = 0;
  let hasSelection = false;
  let sweepTimer = 0;
  let reflect = false;
  let sweep;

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
        outer.roundRect(x - 2, y - 1.5, w + 4, h + 3, 2.5);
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
    // A single reflection crosses the outlines of all visible lines.
    const outline = lines.map(box => {
      const x = box.left - left - 1;
      const y = box.top - top - 1;
      const right = box.right - left + 1;
      const bottom = box.bottom - top + 1;
      return 'M ' + x + ' ' + y + ' H ' + right + ' V ' + bottom + ' H ' + x + ' Z';
    }).join(' ');
    opening.style.clipPath = 'path("' + outline + '")';
    return { width, height };
  }

  function redraw() {
    frame = 0;
    const selection = document.getSelection();
    hasSelection = !forcedColors.matches && selection?.rangeCount === 1 && !selection.isCollapsed &&
      main.contains(selection.anchorNode) && main.contains(selection.focusNode) &&
      !document.activeElement?.closest('input, textarea, [contenteditable]:not([contenteditable="false"])');
    const lines = hasSelection ? visibleLines(selection.getRangeAt(0)) : [];
    if (!lines.length) {
      ribbon.hidden = true;
      reflect = false;
      sweep?.cancel();
      return;
    }
    const { width, height } = build(lines);
    if (!ribbon.isConnected) document.body.append(ribbon);
    ribbon.hidden = false;
    if (!reflect) return;
    reflect = false;
    if (reducedMotion.matches || !opening.style.clipPath || !light.animate) return;
    const overshoot = Math.ceil(height * 0.22);
    sweep = light.animate([
      { transform: 'translateX(calc(-100% - ' + overshoot + 'px)) skewX(-22deg)', opacity: 1 },
      { transform: 'translateX(' + (width + overshoot) + 'px) skewX(-22deg)', opacity: 1 },
    ], { duration: 700, easing: 'cubic-bezier(.3,.14,.28,1)' });
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(redraw);
  }

  document.addEventListener('selectionchange', () => {
    sweep?.cancel();
    reflect = false;
    schedule();
    clearTimeout(sweepTimer);
    if (reducedMotion.matches) return;
    sweepTimer = setTimeout(() => {
      reflect = true;
      schedule();
    }, 90);
  });
  forcedColors.addEventListener('change', schedule);
  document.addEventListener('focusin', () => {
    if (hasSelection) schedule();
  });
  reducedMotion.addEventListener('change', () => {
    sweep?.cancel();
    schedule();
  });
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', () => {
    if (hasSelection) schedule();
  }, { capture: true, passive: true });
})();
