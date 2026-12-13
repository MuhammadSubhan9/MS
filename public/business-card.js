const qr = document.querySelector('#card-qr');
const show = document.querySelector('#show-qr');
const letter = document.querySelector('#letter-opening');
const skip = document.querySelector('#skip-letter');
const card = document.querySelector('.card');

if (typeof qr.showModal === 'function') {
  show.hidden = false;
  document.querySelector('#qr-link').hidden = true;
  show.addEventListener('click', () => qr.showModal());
  document.querySelector('#close-qr').addEventListener('click', () => qr.close());
  qr.addEventListener('close', () => show.focus());
}

const motion = matchMedia('(prefers-reduced-motion: reduce)');
if (!motion.matches && !document.hidden) {
  const root = document.documentElement;
  const paintObserver = typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('paint')
    ? new PerformanceObserver(entries => {
      if (entries.getEntries().some(entry => entry.name === 'first-contentful-paint')) startOpening();
    })
    : null;
  let paintFallback;
  let finishAfter;
  let paintFrame;

  function startOpening() {
    paintObserver?.disconnect();
    clearTimeout(paintFallback);
    root.setAttribute('data-letter-playing', '');
    finishAfter = setTimeout(finishOpening, 1850);
  }

  function finishOpening() {
    const returnFocus = letter.contains(document.activeElement);
    paintObserver?.disconnect();
    clearTimeout(paintFallback);
    clearTimeout(finishAfter);
    cancelAnimationFrame(paintFrame);
    letter.hidden = true;
    card.inert = false;
    root.removeAttribute('data-letter-opening');
    root.removeAttribute('data-letter-playing');
    motion.removeEventListener('change', finishOpening);
    document.removeEventListener('keydown', skipWithEscape);
    if (returnFocus) card.querySelector('.save').focus({ preventScroll: true });
  }

  function skipWithEscape(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      finishOpening();
    }
  }

  letter.addEventListener('animationend', event => {
    if (event.target === letter && event.animationName === 'letter-opening-dismiss') finishOpening();
  });
  skip.addEventListener('click', finishOpening, { once: true });
  motion.addEventListener('change', finishOpening);
  document.addEventListener('keydown', skipWithEscape);
  card.inert = true;
  root.setAttribute('data-letter-opening', '');
  letter.hidden = false;
  if (paintObserver) {
    paintFallback = setTimeout(startOpening, 800);
    paintObserver.observe({ type: 'paint', buffered: true });
  } else {
    paintFrame = requestAnimationFrame(() => { paintFrame = requestAnimationFrame(startOpening); });
  }
}
