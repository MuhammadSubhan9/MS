(() => {
  const dialog = document.querySelector('[data-book-announcement]');
  const opening = document.querySelector('.opening');
  const flags = new URLSearchParams(location.search);
  const navigation = performance.getEntriesByType('navigation')[0];
  const seen = 'portfolio-eleventh-rehearsal-release-seen';
  const replay = flags.get('book-release') === '1';
  if (typeof dialog?.showModal !== 'function' || flags.has('owner') ||
      flags.has('studio-preview') || location.hash || navigation?.type === 'back_forward') return;

  function show() {
    if (document.visibilityState !== 'visible' || document.querySelector('dialog[open]') || scrollY > 0) return;
    try {
      if (!replay && localStorage.getItem(seen)) return;
      dialog.showModal();
      localStorage.setItem(seen, '1');
    } catch {
      // The homepage announcement is available when the browser blocks the pop-up or storage.
    }
  }

  if (opening?.open) opening.addEventListener('close', show, { once: true });
  else show();
})();
