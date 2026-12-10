(() => {
  const main = document.querySelector('#main');
  const forcedColors = matchMedia('(forced-colors: active)');
  const brackets = document.createElement('div');
  const start = document.createElement('span');
  const end = document.createElement('span');
  brackets.className = 'selection-brackets';
  brackets.setAttribute('aria-hidden', 'true');
  brackets.hidden = true;
  start.className = end.className = 'selection-bracket';
  brackets.append(start, end);

  let frame = 0;
  let tracking = false;

  function place(bracket, range, isStart) {
    const node = isStart ? range.startContainer : range.endContainer;
    const offset = isStart ? range.startOffset : range.endOffset;
    const textPoint = node.nodeType === Node.TEXT_NODE &&
      (isStart ? offset < node.length : offset > 0);
    if (!textPoint) {
      bracket.hidden = true;
      return;
    }

    // Measure a selected character so a line wrap uses the correct side of the break.
    const edge = document.createRange();
    edge.setStart(node, isStart ? offset : offset - 1);
    edge.setEnd(node, isStart ? offset + 1 : offset);
    const box = edge.getBoundingClientRect();
    if (!box.width || box.bottom <= 0 || box.top >= innerHeight) {
      bracket.hidden = true;
      return;
    }

    const style = getComputedStyle(node.parentElement);
    const left = isStart !== (style.direction === 'rtl');
    const height = Math.min(box.height + 2, 26);
    bracket.dataset.side = left ? 'left' : 'right';
    bracket.style.setProperty('--selection-x', (left ? box.left - 5 : box.right + 1) + 'px');
    bracket.style.setProperty('--selection-y', (box.top + (box.height - height) / 2) + 'px');
    bracket.style.height = height + 'px';
    bracket.style.color = style.getPropertyValue('--selection-bracket');
    bracket.hidden = false;
  }

  function draw() {
    frame = 0;
    const selection = document.getSelection();
    if (forcedColors.matches || selection?.rangeCount !== 1 || selection.isCollapsed ||
        !main?.contains(selection.anchorNode) || !main.contains(selection.focusNode) ||
        document.activeElement?.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')) {
      tracking = false;
      brackets.hidden = true;
      return;
    }
    tracking = true;
    const range = selection.getRangeAt(0);
    place(start, range, true);
    place(end, range, false);
    if (!brackets.isConnected) document.body.append(brackets);
    brackets.hidden = start.hidden && end.hidden;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  document.addEventListener('selectionchange', schedule);
  forcedColors.addEventListener('change', schedule);
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', () => {
    if (tracking) schedule();
  }, { capture: true, passive: true });
})();
