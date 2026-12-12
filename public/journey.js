(() => {
  const stage = document.querySelector('[data-journey-stage]');
  if (!stage || !CSS.supports('overflow', 'clip')) return;

  const sticky = stage.querySelector('.journey-sticky');
  const viewport = stage.querySelector('.journey-window');
  const track = stage.querySelector('.journey-track');
  const header = document.querySelector('.site-header');
  const entries = [...track.querySelectorAll('[data-journey-entry]')];
  if (entries.length < 2) return;

  const controls = stage.querySelector('[data-journey-controls]');
  const counter = controls.querySelector('[data-journey-position]');
  const announcement = controls.querySelector('[data-journey-announcement]');
  const steps = [...controls.querySelectorAll('[data-journey-step]')];
  const years = [...stage.querySelectorAll('[data-journey-chapter-link]')];
  const targets = new Map();
  entries.forEach((entry, index) => {
    targets.set(entry.id, index);
    if (!targets.has(entry.dataset.journeyYear)) targets.set(entry.dataset.journeyYear, index);
  });

  const canPin = matchMedia('(min-height: 620px) and (prefers-reduced-motion: no-preference)');
  const nativeTimeline = CSS.supports('animation-timeline', 'scroll(root block)') &&
    CSS.supports('animation-range', '1px 2px');
  let horizontal = 0;
  let travel = 0;
  let pinTop = 0;
  let measuredStart = 0;
  let frame = 0;
  let selected = -1;
  let positions = [];
  let lastOffset;
  let currentYear;
  let swipe;
  let initialHash = location.hash;

  function start() {
    return scrollY + stage.getBoundingClientRect().top - pinTop;
  }

  function setActive(index) {
    if (index === selected) return;
    entries[selected]?.removeAttribute('data-journey-active');
    const entry = entries[index];
    entry.setAttribute('data-journey-active', '');
    selected = index;
    const year = years.find(link => link.hash === '#' + entry.dataset.journeyYear);
    if (year !== currentYear) {
      currentYear?.removeAttribute('aria-current');
      year?.setAttribute('aria-current', 'location');
      currentYear = year;
    }
    counter.textContent = (index + 1) + ' / ' + entries.length;
    for (const step of steps) {
      step.setAttribute('aria-disabled', String(!entries[index + Number(step.dataset.journeyStep)]));
    }
    // Fetch nearby photos before they reach the clipped edge of the strip.
    for (const nearby of entries.slice(Math.max(0, index - 1), index + 3)) {
      const photo = nearby.querySelector('.journey-visual img');
      if (photo) photo.loading = 'eager';
    }
  }

  function render() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!travel) return;
    const progress = Math.min(1, Math.max(0, (scrollY - measuredStart) / travel));
    const offset = progress * horizontal;
    if (offset === lastOffset) return;
    lastOffset = offset;
    if (!nativeTimeline) {
      track.style.translate = (-offset).toFixed(2) + 'px 0';
      stage.style.setProperty('--journey-progress', progress.toFixed(4));
    }
    const closest = positions.reduce((best, position, index) =>
      Math.abs(position - offset) < Math.abs(positions[best] - offset) ? index : best, 0);
    setActive(closest);
  }

  function measure() {
    const wasPinned = travel > 0;
    const oldRange = travel;
    const oldStart = measuredStart;
    const oldProgress = wasPinned && scrollY >= oldStart && scrollY <= oldStart + oldRange
      ? (scrollY - oldStart) / oldRange
      : null;

    stage.toggleAttribute('data-journey-pinned', canPin.matches);
    controls.hidden = !canPin.matches;
    const spare = innerHeight - header.offsetHeight - sticky.offsetHeight;
    horizontal = canPin.matches && spare >= 16 ? track.scrollWidth - viewport.clientWidth : 0;
    if (horizontal <= 0) {
      stage.removeAttribute('data-journey-pinned');
      stage.removeAttribute('data-journey-native');
      stage.style.removeProperty('--journey-travel');
      stage.style.removeProperty('--journey-top');
      stage.style.removeProperty('--journey-progress');
      controls.hidden = true;
      track.style.removeProperty('translate');
      currentYear?.removeAttribute('aria-current');
      entries[selected]?.removeAttribute('data-journey-active');
      currentYear = undefined;
      selected = -1;
      travel = 0;
      return;
    }

    pinTop = header.offsetHeight + Math.min(24, Math.floor(spare / 3));
    const perMilestone = Math.max(235, Math.min(410, innerHeight * .44));
    travel = Math.min(horizontal, Math.round((entries.length - 1) * perMilestone));
    const trackLeft = track.getBoundingClientRect().left;
    positions = entries.map(entry => Math.min(horizontal, entry.parentElement.getBoundingClientRect().left - trackLeft));
    stage.style.setProperty('--journey-travel', travel + 'px');
    stage.style.setProperty('--journey-top', pinTop + 'px');
    measuredStart = start();
    lastOffset = undefined;
    if (nativeTimeline) {
      stage.style.setProperty('--journey-start', measuredStart + 'px');
      stage.style.setProperty('--journey-end', measuredStart + travel + 'px');
      stage.style.setProperty('--journey-horizontal', -horizontal + 'px');
      stage.setAttribute('data-journey-native', '');
    }
    if (oldProgress !== null && (travel !== oldRange || Math.abs(measuredStart - oldStart) > 1)) {
      scrollTo({ top: measuredStart + oldProgress * travel, behavior: 'instant' });
    }
    render();
  }

  function goTo(index) {
    if (!travel || !entries[index]) return;
    scrollTo({ top: start() + positions[index] / horizontal * travel, behavior: 'instant' });
    render();
  }

  function followHash() {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); }
    catch { return; }
    const index = targets.get(id);
    if (index === undefined) return;
    if (travel) goTo(index);
    else document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function pick(index, hash) {
    const entry = entries[index];
    if (!entry) return;
    initialHash = '';
    if (hash && location.hash !== hash) history.pushState(history.state, '', hash);
    goTo(index);
    announcement.textContent = entry.querySelector('.journey-title').textContent;
  }

  addEventListener('scroll', () => {
    if (travel && !frame) frame = requestAnimationFrame(render);
  }, { passive: true });
  addEventListener('hashchange', followHash);
  addEventListener('pageshow', event => {
    measure();
    if (event.persisted) {
      initialHash = '';
      return;
    }
    followHash();
    // Resolve the initial fragment again after the browser's own anchor alignment.
    document.fonts.ready.then(() => requestAnimationFrame(() => {
      if (!initialHash || initialHash !== location.hash) return;
      initialHash = '';
      measure();
      followHash();
    }));
  });
  for (const event of ['wheel', 'keydown', 'pointerdown']) {
    addEventListener(event, () => { initialHash = ''; }, { once: true, passive: true });
  }
  addEventListener('resize', measure);
  canPin.addEventListener('change', measure);
  if ('ResizeObserver' in window) {
    const size = new ResizeObserver(measure);
    size.observe(sticky);
    size.observe(header);
  }
  document.fonts.ready.then(measure);

  stage.addEventListener('click', event => {
    if (!travel || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const year = event.target.closest('[data-journey-chapter-link]');
    if (!year) return;
    event.preventDefault();
    pick(targets.get(year.hash.slice(1)), year.hash);
  });

  for (const step of steps) step.addEventListener('click', () => {
    const index = selected + Number(step.dataset.journeyStep);
    if (entries[index]) pick(index, '#' + entries[index].id);
  });

  viewport.addEventListener('focusin', event => {
    if (!travel || !event.target.matches(':focus-visible')) return;
    const entry = event.target.closest('[data-journey-entry]');
    if (!entry) return;
    render();
    const target = event.target.getBoundingClientRect();
    const bounds = viewport.getBoundingClientRect();
    if (target.left < bounds.left || target.right > bounds.right) goTo(targets.get(entry.id));
  });

  viewport.addEventListener('pointerdown', event => {
    if (!travel || !event.isPrimary || event.pointerType === 'mouse') return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  viewport.addEventListener('pointerup', event => {
    if (event.pointerId !== swipe?.id) return;
    const x = event.clientX - swipe.x;
    const y = event.clientY - swipe.y;
    swipe = undefined;
    if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.4) pick(selected + (x < 0 ? 1 : -1));
  });
  viewport.addEventListener('pointercancel', event => {
    if (event.pointerId === swipe?.id) swipe = undefined;
  });

  measure();
  followHash();
})();
