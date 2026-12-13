const qr = document.querySelector('#card-qr');
const show = document.querySelector('#show-qr');
const letter = document.querySelector('#letter-opening');
const skip = document.querySelector('#skip-letter');
const card = document.querySelector('.card');
const identity = card.querySelector('.identity');

history.scrollRestoration = 'manual';
window.scrollTo(0, 0);
window.addEventListener('pageshow', event => {
  if (event.persisted) window.scrollTo(0, 0);
});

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
    finishAfter = setTimeout(finishOpening, 2050);
  }

  function finishOpening() {
    const returnFocus = letter.contains(document.activeElement);
    paintObserver?.disconnect();
    clearTimeout(paintFallback);
    clearTimeout(finishAfter);
    cancelAnimationFrame(paintFrame);
    letter.hidden = true;
    card.inert = false;
    root.removeAttribute('data-letter-ready');
    root.removeAttribute('data-letter-opening');
    root.removeAttribute('data-letter-playing');
    motion.removeEventListener('change', finishOpening);
    document.removeEventListener('keydown', skipWithEscape);
    window.removeEventListener('resize', finishOpening);
    if (returnFocus) card.querySelector('.save').focus({ preventScroll: true });
  }

  function skipWithEscape(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      finishOpening();
    }
  }

  identity.addEventListener('animationend', event => {
    if (event.target === identity && event.animationName === 'letter-card-flight') finishOpening();
  });
  skip.addEventListener('click', finishOpening, { once: true });
  motion.addEventListener('change', finishOpening);
  document.addEventListener('keydown', skipWithEscape);
  window.addEventListener('resize', finishOpening);
  card.inert = true;
  root.setAttribute('data-letter-opening', '');
  letter.hidden = false;

  // Compute the flight from the envelope to the real header before transforming it.
  const envelope = letter.querySelector('.envelope').getBoundingClientRect();
  const heading = identity.getBoundingClientRect();
  const scale = Math.min(envelope.width * .86 / heading.width, envelope.height * .62 / heading.height);
  const centerX = heading.left + heading.width / 2;
  const centerY = heading.top + heading.height / 2;
  const envelopeX = envelope.left + envelope.width / 2 - centerX;
  const insideY = envelope.top + envelope.height * .57 - centerY;
  const clearY = envelope.top - heading.height * scale / 2 - 6 - centerY;
  const bankScale = scale + (1 - scale) * .56;
  const bankAngle = 5;
  const radians = bankAngle * Math.PI / 180;
  const bankHalfWidth = bankScale * (heading.width * Math.cos(radians) + heading.height * Math.sin(radians)) / 2;
  const bankHalfHeight = bankScale * (heading.height * Math.cos(radians) + heading.width * Math.sin(radians)) / 2;
  const bankX = Math.min(56, envelope.width * .16, root.clientWidth - centerX - bankHalfWidth - 10);
  const bankY = Math.max(bankHalfHeight + 10 - centerY, Math.min(-12, clearY * .62 - 18));

  identity.style.setProperty('--letter-inside', `translate3d(${envelopeX}px, ${insideY}px, 0) scale(${scale}) rotate(0deg)`);
  identity.style.setProperty('--letter-clear', `translate3d(${envelopeX}px, ${clearY}px, 0) scale(${scale}) rotate(0deg)`);
  identity.style.setProperty('--letter-bank', `translate3d(${bankX}px, ${bankY}px, 0) scale(${bankScale}) rotate(${bankAngle}deg)`);
  root.setAttribute('data-letter-ready', '');
  if (paintObserver) {
    paintFallback = setTimeout(startOpening, 800);
    paintObserver.observe({ type: 'paint', buffered: true });
  } else {
    paintFrame = requestAnimationFrame(() => { paintFrame = requestAnimationFrame(startOpening); });
  }
}
