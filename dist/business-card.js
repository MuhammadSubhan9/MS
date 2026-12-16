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
  trigger.addEventListener('click', () => {
    const origin = trigger.getBoundingClientRect();
    const x = Math.min(55, Math.max(-55, (origin.left + origin.width / 2 - innerWidth / 2) * .25));
    const y = Math.min(50, Math.max(-50, (origin.top + origin.height / 2 - innerHeight / 2) * .25));
    dialog.style.setProperty('--dialog-start-x', x + 'px');
    dialog.style.setProperty('--dialog-start-y', y + 'px');
    dialog.showModal();
  });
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

const menu = document.querySelector('#card-context');
const feedback = document.querySelector('#card-feedback');

if (typeof menu.showPopover === 'function') {
  const items = Array.from(menu.querySelectorAll('button'));
  const copySelection = menu.querySelector('[data-action="copy-selection"]');
  const copyLink = menu.querySelector('[data-action="copy-link"]');
  let lastFocus;
  let selectedText = '';
  let selectedLink = '';
  let feedbackTimer;

  document.addEventListener('contextmenu', event => {
    if ((event.shiftKey && event.button === 2) || event.defaultPrevented) return;
    event.preventDefault();
    const target = event.target instanceof Element ? event.target : document.body;
    if (menu.contains(target)) return;

    closeMenu();
    lastFocus = document.activeElement;
    selectedText = getSelection()?.toString() || '';
    const link = target.closest('a[href]');
    selectedLink = link?.href || location.origin + location.pathname;
    copySelection.hidden = !selectedText || !navigator.clipboard;
    copyLink.hidden = !navigator.clipboard;
    copyLink.textContent = link ? 'Copy link address' : 'Copy card link';

    const canOpenCardActions = !card.inert && !document.querySelector('.card-dialog[open]');
    items.find(item => item.dataset.action === 'profile').hidden = !canOpenCardActions || profile.open || typeof profile.showModal !== 'function';
    items.find(item => item.dataset.action === 'qr').hidden = !canOpenCardActions || qr.open || typeof qr.showModal !== 'function';
    items.find(item => item.dataset.action === 'skip').hidden = letter.hidden;
    const visible = visibleItems();
    if (!visible.length) return;

    const bounds = target.getBoundingClientRect();
    const pointer = event.clientX || event.clientY;
    (target.closest('.card-dialog[open]') || document.body).append(menu);
    menu.hidden = false;
    menu.showPopover();
    const x = pointer ? event.clientX : Math.max(12, bounds.left);
    const y = pointer ? event.clientY : Math.max(12, bounds.bottom);
    menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
    visible[0].focus({ preventScroll: true });
  });

  menu.addEventListener('click', async event => {
    const action = event.target.closest('button')?.dataset.action;
    if (!action) return;
    closeMenu(true);

    const controls = { profile: '#show-profile', qr: '#show-qr', skip: '#skip-letter' };
    if (controls[action]) {
      document.querySelector(controls[action]).click();
      return;
    }

    try {
      await navigator.clipboard.writeText(action === 'copy-selection' ? selectedText : selectedLink);
      showFeedback(action === 'copy-selection' ? 'Text copied' : 'Link copied');
    } catch {
      showFeedback('Copy unavailable');
    }
  });

  document.addEventListener('keydown', event => {
    if (menu.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMenu(true);
      return;
    }
    if (event.key === 'Tab') {
      closeMenu(true);
      return;
    }
    const visible = visibleItems();
    const index = visible.indexOf(document.activeElement);
    if (event.key === 'Home') {
      event.preventDefault();
      visible[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      visible.at(-1).focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      visible[(index + step + visible.length) % visible.length].focus();
    }
  }, true);
  document.addEventListener('pointerdown', event => {
    if (!menu.contains(event.target)) closeMenu();
  });
  window.addEventListener('resize', () => closeMenu());
  window.addEventListener('scroll', () => closeMenu(), { passive: true });

  function visibleItems() {
    return items.filter(item => !item.hidden);
  }

  function closeMenu(restoreFocus = false) {
    if (menu.hidden) return;
    if (menu.matches(':popover-open')) menu.hidePopover();
    menu.hidden = true;
    if (restoreFocus && lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  }

  function showFeedback(message) {
    clearTimeout(feedbackTimer);
    if (feedback.matches(':popover-open')) feedback.hidePopover();
    (document.querySelector('.card-dialog[open]') || document.body).append(feedback);
    feedback.textContent = message;
    feedback.hidden = false;
    feedback.showPopover();
    if (!motion.matches) feedback.animate([{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }], 200);
    feedbackTimer = setTimeout(() => {
      if (feedback.matches(':popover-open')) feedback.hidePopover();
      feedback.hidden = true;
      feedback.textContent = '';
    }, 2000);
  }
}

let destinationPending = false;
document.addEventListener('click', event => {
  const control = event.target.closest('button, a[href]');
  if (!control || motion.matches || event.defaultPrevented) return;
  control.animate([{ scale: '.965' }, { scale: '1.018', offset: .6 }, { scale: '1' }], {
    duration: 255, easing: 'cubic-bezier(.2, .72, .25, 1)',
  });
  if (!control.matches('a[href]:not(.save):not([download])') || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || (control.target && control.target !== '_self')) return;
  if (control.protocol !== 'https:' && control.protocol !== 'http:') return;
  if (control.hash && control.origin === location.origin && control.pathname === location.pathname) return;

  event.preventDefault();
  if (destinationPending) return;
  destinationPending = true;
  setTimeout(() => {
    destinationPending = false;
    location.assign(control.href);
  }, 155);
});

function installLacquerLight() {
  const hover = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const canvas = document.querySelector('.salon-reveal');
  const beam = document.querySelector('.card-rim-light span');
  const ctx = canvas?.getContext('2d');
  if (!ctx || !beam) return;

  const root = document.documentElement;
  const lacquer = new Image();
  lacquer.src = '/images/card-oxblood-lacquer.webp';
  let frame = 0;
  let geometry;
  let pointer;
  let mask;
  let reflection;

  function hideLight() {
    root.removeAttribute('data-lacquer-light');
    cancelAnimationFrame(frame);
    frame = 0;
    pointer = null;
  }

  function sizeLight() {
    const size = Math.round(Math.min(320, Math.max(214, Math.min(innerWidth, innerHeight) * .47)));
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = canvas.height = Math.round(size * ratio);
    canvas.style.width = canvas.style.height = size + 'px';
    ctx.scale(canvas.width / size, canvas.height / size);
    const half = size / 2;
    mask = ctx.createRadialGradient(half, half, 0, half, half, half);
    mask.addColorStop(0, '#fff');
    mask.addColorStop(.33, '#fffe');
    mask.addColorStop(.69, '#fff6');
    mask.addColorStop(1, '#fff0');
    reflection = ctx.createRadialGradient(half, half, 0, half, half, half);
    reflection.addColorStop(0, '#e7aa6248');
    reflection.addColorStop(.55, '#a54d6a24');
    reflection.addColorStop(1, '#a54d6a00');

    const width = root.clientWidth;
    const height = innerHeight;
    const stretch = Math.max(width / lacquer.naturalWidth, height / lacquer.naturalHeight);
    const imageWidth = lacquer.naturalWidth * stretch;
    const imageHeight = lacquer.naturalHeight * stretch;
    geometry = {
      size, imageWidth, imageHeight, offsetX: (width - imageWidth) / 2, offsetY: (height - imageHeight) * .43,
      card: card.getBoundingClientRect(),
    };
  }

  function paintLight() {
    frame = 0;
    if (!pointer || !lacquer.naturalWidth || motion.matches || card.inert || qr.open || profile.open) return;
    if (!geometry) sizeLight();
    const { size, imageWidth, imageHeight, offsetX, offsetY } = geometry;
    const { x, y } = pointer;
    const left = x - size / 2;
    const top = y - size / 2;

    // Sample the stationary lacquer beneath the pointer instead of moving the pattern.
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(lacquer, offsetX - left, offsetY - top, imageWidth, imageHeight);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = reflection;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
    canvas.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
    beam.style.transform = 'translate3d(' + (x - geometry.card.left) + 'px,' + (y - geometry.card.top) + 'px,0) translate(-50%, -50%)';
    root.setAttribute('data-lacquer-light', '');
  }

  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !hover.matches || motion.matches || card.inert || qr.open || profile.open) return;
    pointer = { x: event.clientX, y: event.clientY };
    if (!frame) frame = requestAnimationFrame(paintLight);
  }, { passive: true });
  lacquer.addEventListener('load', () => {
    if (pointer && !frame) frame = requestAnimationFrame(paintLight);
  }, { once: true });
  root.addEventListener('pointerleave', hideLight);
  window.addEventListener('blur', hideLight);
  window.addEventListener('resize', resetGeometry);
  window.addEventListener('scroll', resetGeometry, { passive: true });
  motion.addEventListener('change', hideLight);
  hover.addEventListener('change', hideLight);

  function resetGeometry() {
    geometry = null;
    hideLight();
  }
}

installLacquerLight();

function installLetterOpening() {
  if (motion.matches) return;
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

    // Resolve the artwork textures while the envelope is still sealed.
    const portraitLayout = matchMedia('(orientation: portrait)').matches;
    const backdrop = portraitLayout ? 'card-velvet-salon-mobile.webp' : 'card-velvet-salon.webp';
    const images = [backdrop, 'card-engraved-foil.webp', 'card-oxblood-lacquer.webp'].map(filename => {
      const texture = new Image();
      texture.src = '/images/' + filename;
      return texture.decode();
    });
    artworkFallback = setTimeout(queuePlayback, 640);
    const portraitReady = identity.querySelector('.portrait img')?.decode();
    Promise.allSettled([...images, portraitReady, document.fonts.ready]).then(queuePlayback);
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
    window.removeEventListener('resize', handleResize);
    if (returnFocus) card.querySelector('.save').focus({ preventScroll: true });
  }

  function handleResize() {
    // Mobile browser controls can resize the viewport vertically while the envelope opens.
    if (root.clientWidth !== viewportWidth) finishOpening();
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
  window.addEventListener('resize', handleResize);
  card.inert = true;
  root.setAttribute('data-letter-opening', '');
  letter.hidden = false;
  const viewportWidth = root.clientWidth;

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

if (document.hidden) {
  document.addEventListener('visibilitychange', function openWhenVisible() {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange', openWhenVisible);
    installLetterOpening();
  });
} else {
  installLetterOpening();
}
