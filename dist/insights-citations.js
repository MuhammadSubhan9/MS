const preview = document.querySelector('#insights-source-preview');

if (preview && typeof preview.showPopover === 'function') {
  const title = preview.querySelector('#insights-preview-title');
  const meta = preview.querySelector('.insights-preview-meta');
  const sourceLink = preview.querySelector('.insights-preview-link');
  const closeButton = preview.querySelector('.insights-preview-close');
  const viewport = window.visualViewport;
  let citation;
  let frame;

  function clearCitation() {
    citation?.setAttribute('aria-expanded', 'false');
    citation = null;
  }

  function closePreview(returnFocus) {
    const trigger = citation;
    if (preview.matches(':popover-open')) preview.hidePopover();
    clearCitation();
    if (returnFocus) trigger?.focus({ preventScroll: true });
  }

  function placePreview() {
    if (!citation || !preview.matches(':popover-open')) return;
    const edge = 12;
    const gap = 9;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? document.documentElement.clientWidth;
    const height = viewport?.height ?? document.documentElement.clientHeight;
    const trigger = citation.getBoundingClientRect();
    if (trigger.bottom <= top || trigger.top >= top + height) {
      closePreview(false);
      return;
    }
    preview.style.maxWidth = Math.max(0, width - edge * 2) + 'px';
    preview.style.maxHeight = Math.max(0, height - edge * 2) + 'px';
    const box = preview.getBoundingClientRect();
    const x = Math.max(left + edge, Math.min(trigger.left, left + width - box.width - edge));
    const below = trigger.bottom + gap + box.height <= top + height - edge;
    const preferredTop = below ? trigger.bottom + gap : trigger.top - gap - box.height;
    const y = Math.max(top + edge, Math.min(preferredTop, top + height - box.height - edge));
    preview.style.left = x + 'px';
    preview.style.top = y + 'px';
  }

  function queuePlacement() {
    if (!citation || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      placePreview();
    });
  }

  for (const trigger of document.querySelectorAll('.insights-citation a')) {
    const reference = document.getElementById(trigger.hash.slice(1));
    const source = reference?.querySelector('.insights-reference-title');
    if (!source) continue;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', preview.id);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (citation === trigger) {
        closePreview(true);
        return;
      }
      clearCitation();
      citation = trigger;
      title.textContent = source.textContent;
      meta.textContent = ['publisher', 'date']
        .map(field => reference.querySelector('.insights-reference-' + field)?.textContent)
        .filter(Boolean).join(' · ');
      meta.hidden = !meta.textContent;
      sourceLink.href = source.href;
      if (!preview.matches(':popover-open')) preview.showPopover();
      trigger.setAttribute('aria-expanded', 'true');
      placePreview();
      if (citation) sourceLink.focus({ preventScroll: true });
    });
  }

  closeButton.addEventListener('click', () => closePreview(true));
  preview.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePreview(true);
    }
  });
  preview.addEventListener('toggle', () => {
    if (!preview.matches(':popover-open')) clearCitation();
  });
  addEventListener('scroll', queuePlacement, { passive: true });
  addEventListener('resize', queuePlacement);
  viewport?.addEventListener('scroll', queuePlacement, { passive: true });
  viewport?.addEventListener('resize', queuePlacement);
}
