(() => {
  const { analyticsOrigin } = document.currentScript.dataset;
  if (location.origin !== analyticsOrigin || ['#edit', '#preview-now'].includes(location.hash) ||
      (location.pathname === '/' && new URLSearchParams(location.search).get('owner') === '1') ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://scripts.simpleanalyticscdn.com/latest.js';
  document.head.append(tag);
})();
