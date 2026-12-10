(() => {
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) return;
  const target = new URL(canonical.href);
  if (target.origin !== location.origin || target.pathname !== location.pathname ||
      navigator.globalPrivacyControl || ['1', 'yes'].includes(navigator.doNotTrack) ||
      ['1', 'yes'].includes(window.doNotTrack)) return;

  function count() {
    if (document.prerendering || document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', count);
    document.removeEventListener('prerenderingchange', count);
    fetch('/api/article-view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: target.pathname }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    }).catch(() => {});
  }

  document.addEventListener('visibilitychange', count);
  document.addEventListener('prerenderingchange', count);
  count();
})();
