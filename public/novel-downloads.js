(() => {
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical?.href !== location.origin + location.pathname ||
      navigator.globalPrivacyControl || ['1', 'yes'].includes(navigator.doNotTrack) ||
      ['1', 'yes'].includes(window.doNotTrack)) return;

  function count(event) {
    if (!event.isTrusted || event.defaultPrevented ||
        event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
    fetch('/api/novel/download-click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: event.currentTarget.dataset.novelDownload }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    }).catch(() => {});
  }

  for (const link of document.querySelectorAll('[data-novel-download]')) {
    link.addEventListener('click', count);
    link.addEventListener('auxclick', count);
  }
})();
