const qr = document.querySelector('#card-qr');
const profile = document.querySelector('#card-profile');
const letter = document.querySelector('#letter-opening');
const skip = document.querySelector('#skip-letter');
const card = document.querySelector('.card');
const identity = card.querySelector('.identity');
const motion = matchMedia('(prefers-reduced-motion: reduce)');

history.scrollRestoration = 'manual';
window.scrollTo(0, 0);
window.addEventListener('pageshow', event => {
  if (event.persisted) window.scrollTo(0, 0);
});

if (typeof qr.showModal === 'function') {
  wireDialog(qr, '#show-qr', '#qr-link');
  wireDialog(profile, '#show-profile', '#profile-link');
}

function wireDialog(dialog, triggerSelector, fallbackSelector) {
  const trigger = document.querySelector(triggerSelector);
  trigger.hidden = false;
  document.querySelector(fallbackSelector).hidden = true;
  trigger.addEventListener('click', () => dialog.showModal());
  dialog.querySelector('.card-dialog-close').addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('close', () => {
    dialog.removeAttribute('data-dialog-closing');
    trigger.focus({ preventScroll: true });
  });

  function dismiss() {
    if (dialog.hasAttribute('data-dialog-closing')) return;
    if (motion.matches) {
      dialog.close();
      return;
    }
    const panel = getComputedStyle(dialog);
    dialog.style.setProperty('--dialog-exit-transform', panel.transform);
    dialog.style.setProperty('--dialog-exit-opacity', panel.opacity);
    dialog.style.setProperty('--dialog-exit-backdrop', getComputedStyle(dialog, '::backdrop').opacity);
    dialog.setAttribute('data-dialog-closing', '');
    const exit = dialog.getAnimations().find(animation => animation.animationName === 'dialog-dismiss');
    const close = () => { if (dialog.hasAttribute('data-dialog-closing')) dialog.close(); };
    if (exit) exit.finished.then(close, close);
    else close();
  }
}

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
  let artworkFallback;
  let preparing = false;

  function startOpening() {
    if (preparing || letter.hidden) return;
    preparing = true;
    paintObserver?.disconnect();
    clearTimeout(paintFallback);

    // Resolve the two artwork textures while the envelope is still sealed.
    const portraitLayout = matchMedia('(orientation: portrait)').matches;
    const backdrop = portraitLayout ? 'card-velvet-salon-mobile.webp' : 'card-velvet-salon.webp';
    const images = [backdrop, 'card-engraved-foil.webp'].map(filename => {
      const texture = new Image();
      texture.src = '/images/' + filename;
      return texture.decode();
    });
    artworkFallback = setTimeout(queuePlayback, 640);
    Promise.allSettled([...images, document.fonts.ready]).then(queuePlayback);
  }

  function queuePlayback() {
    if (letter.hidden || root.hasAttribute('data-letter-playing') || !artworkFallback) return;
    clearTimeout(artworkFallback);
    artworkFallback = undefined;
    // Let the first frames render before starting the choreography.
    const readyBy = performance.now() + 500;
    let previousFrame = 0;
    let stableFrames = 0;

    function waitForFrame(time) {
      stableFrames = previousFrame && time - previousFrame < 34 ? stableFrames + 1 : 0;
      previousFrame = time;
      if (stableFrames < 5 && time < readyBy) {
        paintFrame = requestAnimationFrame(waitForFrame);
        return;
      }
      root.setAttribute('data-letter-playing', '');
      finishAfter = setTimeout(finishOpening, 5100);
    }
    paintFrame = requestAnimationFrame(waitForFrame);
  }

  function finishOpening() {
    const returnFocus = letter.contains(document.activeElement);
    paintObserver?.disconnect();
    clearTimeout(paintFallback);
    clearTimeout(finishAfter);
    clearTimeout(artworkFallback);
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
  const clearY = envelope.top - heading.height * scale / 2 - 10 - centerY;
  const bankScale = scale + (1 - scale) * .56;
  const bankAngle = root.clientWidth < 540 ? 8 : 13;
  const radians = bankAngle * Math.PI / 180;
  const bankHalfWidth = bankScale * (heading.width * Math.cos(radians) + heading.height * Math.sin(radians)) / 2;
  const bankHalfHeight = bankScale * (heading.height * Math.cos(radians) + heading.width * Math.sin(radians)) / 2;
  const bankX = Math.min(104, envelope.width * .29, root.clientWidth - centerX - bankHalfWidth - 10);
  const bankY = Math.max(bankHalfHeight + 10 - centerY, Math.min(-12, clearY * .62 - 18));

  identity.style.setProperty('--letter-inside', `perspective(1100px) translate3d(${envelopeX}px, ${insideY}px, 0) scale(${scale}) rotateZ(0deg) rotateX(0deg) rotateY(0deg)`);
  identity.style.setProperty('--letter-clear', `perspective(1100px) translate3d(${envelopeX}px, ${clearY}px, 0) scale(${scale}) rotateZ(-3deg) rotateX(0deg) rotateY(0deg)`);
  identity.style.setProperty('--letter-bank', `perspective(1100px) translate3d(${bankX}px, ${bankY}px, 0) scale(${bankScale}) rotateZ(${bankAngle}deg) rotateX(11deg) rotateY(-19deg)`);
  root.setAttribute('data-letter-ready', '');
  if (paintObserver) {
    paintFallback = setTimeout(startOpening, 800);
    paintObserver.observe({ type: 'paint', buffered: true });
  } else {
    paintFrame = requestAnimationFrame(() => { paintFrame = requestAnimationFrame(startOpening); });
  }
}
