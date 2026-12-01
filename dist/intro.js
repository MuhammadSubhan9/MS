(() => {
  const intro = document.querySelector('.opening');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const navigation = performance.getEntriesByType('navigation')[0];
  const storageKey = 'subhan-intro-seen';
  const openingDuration = 3200;
  if (document.documentElement.classList.contains('page-transitioning')) return;
  if (!intro?.showModal || reducedMotion.matches || location.hash || navigation?.type === 'back_forward') return;

  try {
    if (sessionStorage.getItem(storageKey) === '1') return;
    sessionStorage.setItem(storageKey, '1');
  } catch {
    return;
  }

  const root = document.documentElement;
  const skip = intro.querySelector('.opening-skip');
  let hold;
  let cleanup;
  let movingName;

  function closeIntro() {
    clearTimeout(hold);
    clearTimeout(cleanup);
    movingName?.remove();
    movingName = null;
    root.classList.remove('intro-playing', 'intro-leaving', 'intro-name-moving');
    intro.close();
    intro.classList.remove('leaving');
    reducedMotion.removeEventListener('change', onMotionChange);
    removeEventListener('pagehide', closeIntro);
    removeEventListener('resize', onResize);
  }

  function onResize() {
    if (movingName) closeIntro();
  }

  function carryName(duration) {
    const from = [...intro.querySelectorAll('.opening-name > span > span')];
    const to = [...document.querySelectorAll('#home-title .name-line > span')];
    if (!HTMLElement.prototype.showPopover || !from.length || from.length !== to.length) return false;

    root.classList.add('intro-name-settled');
    const overlay = document.createElement('div');
    overlay.className = 'intro-name-flight';
    overlay.setAttribute('popover', 'manual');
    overlay.setAttribute('aria-hidden', 'true');
    const animations = [];

    from.forEach((line, index) => {
      const start = line.getBoundingClientRect();
      const end = to[index].getBoundingClientRect();
      const sourceStyle = getComputedStyle(line);
      const targetStyle = getComputedStyle(to[index]);
      const scale = parseFloat(targetStyle.fontSize) / parseFloat(sourceStyle.fontSize);
      const x = end.left - start.left;
      const y = end.top - start.top;

      [sourceStyle, targetStyle].forEach((style, target) => {
        const word = document.createElement('span');
        word.textContent = line.textContent;
        Object.assign(word.style, {
          left: `${start.left}px`, top: `${start.top}px`,
          fontFamily: style.fontFamily, fontSize: style.fontSize,
          fontStyle: style.fontStyle, fontWeight: style.fontWeight,
          lineHeight: style.lineHeight, letterSpacing: style.letterSpacing, color: style.color,
        });
        overlay.append(word);
        animations.push(() => {
          word.animate([
            { transform: `translate(0, 0) scale(${target ? 1 / scale : 1})` },
            { transform: `translate(${x}px, ${y}px) scale(${target ? 1 : scale})` },
          ], { duration, easing:'cubic-bezier(.55, .05, .22, 1)', fill:'both' });
          word.animate(target ? [{ opacity:0 }, { opacity:0, offset:.46 }, { opacity:1, offset:.57 }, { opacity:1 }]
            : [{ opacity:1 }, { opacity:1, offset:.45 }, { opacity:0, offset:.54 }, { opacity:0 }],
          { duration, fill:'both' });
        });
      });
    });

    intro.append(overlay);
    try { overlay.showPopover(); }
    catch { overlay.remove(); return false; }
    movingName = overlay;
    root.classList.add('intro-name-moving');
    animations.forEach(start => start());
    return true;
  }

  function dismiss(focusContent = false) {
    if (intro.classList.contains('leaving')) {
      if (focusContent) enterPortfolio();
      return;
    }
    const exitDuration = focusContent ? 180 : 470;
    clearTimeout(hold);
    intro.style.setProperty('--opening-exit', exitDuration + 'ms');
    root.classList.replace('intro-playing', 'intro-leaving');
    intro.classList.add('leaving');
    const travelDuration = 780;
    const carrying = !focusContent && carryName(travelDuration);
    cleanup = setTimeout(focusContent ? enterPortfolio : closeIntro, carrying ? travelDuration : exitDuration);
  }

  function enterPortfolio() {
    closeIntro();
    document.querySelector('#main')?.focus({ preventScroll: true });
  }

  function onMotionChange(event) {
    if (event.matches) closeIntro();
  }

  skip.addEventListener('click', () => dismiss(true));
  intro.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss(true);
  });
  reducedMotion.addEventListener('change', onMotionChange);
  addEventListener('pagehide', closeIntro);
  addEventListener('resize', onResize);
  intro.style.setProperty('--opening-duration', openingDuration + 'ms');
  root.classList.add('intro-playing');
  scrollTo({ top: 0, behavior: 'instant' });
  intro.showModal();
  hold = setTimeout(dismiss, openingDuration);
})();
