const motion = matchMedia('(width > 760px) and (not (pointer: coarse)) and (prefers-reduced-motion: no-preference)');
const groups = document.querySelectorAll([
  '[data-reveal]', '.featured-project', '.home-writing figure', '.now-panel > *',
  '.about-records .share-heading', '.work-section .share-heading', '.journey-history-heading',
  '.project-index > .project-entry', '.article-section', '.article-nav',
  '.synopsis-title', '.synopsis-copy', '.excerpt-heading',
].join(', '));

if (motion.matches && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.remove('reveal-pending');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });

  for (const group of groups) {
    if (group.getBoundingClientRect().top < innerHeight || group.matches(':target, :focus-within') || group.querySelector(':target')) continue;
    group.classList.add('scroll-reveal', 'reveal-pending');
    const parts = group.querySelectorAll(`
      :scope > :is(h2, h3, p, .reading),
      :scope > :is(.feature-copy, .share-heading) > :is(h2, h3, p),
      :scope.excerpt-heading > div > :is(h2, p)
    `);
    let order = 0;
    for (const part of parts) {
      if (part.querySelector('a[href], button, summary, input, select, textarea')) continue;
      part.classList.add('reveal-part');
      part.style.setProperty('--reveal-delay', `${Math.min(order++, 4) * 65}ms`);
    }
    observer.observe(group);
  }

  motion.addEventListener('change', () => {
    observer.disconnect();
    for (const group of groups) group.classList.remove('reveal-pending');
  }, { once: true });
}

const stage = document.querySelector('.experience-stage');
const track = stage?.querySelector('.experience-track');
if (track?.children.length > 1 && CSS.supports('overflow', 'clip')) {
  const sticky = stage.querySelector('.experience-sticky');
  const viewport = stage.querySelector('.experience-window');
  const header = document.querySelector('.site-header');
  const jumps = stage.querySelector('.experience-jumps');
  const stops = [...jumps.querySelectorAll('a')].map(link => ({ link, card: document.getElementById(link.hash.slice(1)), position: 0 }));
  const desktop = matchMedia('(min-width: 1100px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)');
  const coarsePointer = matchMedia('(pointer: coarse)');
  const nativeTimeline = CSS.supports('animation-timeline', 'scroll(root block)') &&
    CSS.supports('animation-range', '1px 2px');
  let travel = 0;
  let pinTop = 0;
  let start = 0;
  let offset;
  let frame = 0;
  let currentLink = null;

  function activeStop(active) {
    if (active === currentLink) return;
    currentLink?.removeAttribute('aria-current');
    active?.setAttribute('aria-current', 'location');
    currentLink = active;
  }

  function render() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!travel) return;
    const next = Math.min(travel, Math.max(0, scrollY - start));
    if (next === offset) return;
    offset = next;
    if (!nativeTimeline) track.style.translate = `${-offset}px 0`;
    const nearest = stops.reduce((best, stop) => Math.abs(stop.position - offset) < Math.abs(best.position - offset) ? stop : best);
    activeStop(nearest.link);
  }

  function goTo(stop, behavior) {
    scrollTo({ top: start + stop.position, behavior });
    if (behavior === 'instant') render();
  }

  function measure() {
    const wide = desktop.matches && !coarsePointer.matches;
    stage.toggleAttribute('data-pinned', wide);
    travel = 0;
    if (wide) {
      const spareHeight = innerHeight - header.offsetHeight - sticky.offsetHeight;
      if (spareHeight >= 48) {
        pinTop = header.offsetHeight + Math.max(24, Math.round(spareHeight * .35));
        travel = Math.max(0, track.scrollWidth - viewport.clientWidth);
      }
    }

    if (travel > 0) {
      stage.style.setProperty('--experience-travel', `${travel}px`);
      stage.style.setProperty('--experience-top', `${pinTop}px`);
      const trackLeft = track.getBoundingClientRect().left;
      for (const stop of stops) {
        const card = stop.card.getBoundingClientRect();
        stop.position = Math.max(0, Math.min(travel, card.left - trackLeft + (card.width - viewport.clientWidth) / 2));
      }
      start = scrollY + stage.getBoundingClientRect().top - pinTop;
      offset = undefined;
      if (nativeTimeline) {
        stage.style.setProperty('--experience-start', `${start}px`);
        stage.style.setProperty('--experience-end', `${start + travel}px`);
        stage.setAttribute('data-experience-native', '');
      }
      render();
    } else {
      stage.removeAttribute('data-pinned');
      stage.removeAttribute('data-experience-native');
      stage.style.removeProperty('--experience-travel');
      stage.style.removeProperty('--experience-top');
      track.style.removeProperty('translate');
      offset = 0;
      activeStop(null);
    }
  }

  addEventListener('scroll', () => {
    if (travel && !frame) frame = requestAnimationFrame(render);
  }, { passive: true });
  addEventListener('resize', measure);
  function showHash() {
    const stop = stops.find(({ link }) => link.hash === location.hash);
    if (travel && stop) goTo(stop, 'instant');
  }
  addEventListener('pageshow', () => { measure(); showHash(); });
  addEventListener('hashchange', showHash);
  desktop.addEventListener('change', measure);
  coarsePointer.addEventListener('change', measure);
  document.fonts.ready.then(measure);
  jumps.addEventListener('click', event => {
    if (!travel || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const stop = stops.find(({ link }) => link === event.target.closest('a'));
    if (!stop) return;
    event.preventDefault();
    goTo(stop, 'smooth');
  });
  viewport.addEventListener('focusin', event => {
    if (!travel || !event.target.matches(':focus-visible')) return;
    requestAnimationFrame(() => {
      if (!travel || document.activeElement !== event.target) return;
      // Scroll-driven transforms can still be showing the previous scroll position after Tab.
      render();
      const displayed = parseFloat(getComputedStyle(track).translate) || 0;
      const adjust = -offset - displayed;
      const target = event.target.getBoundingClientRect();
      const windowBox = viewport.getBoundingClientRect();
      if (target.left + adjust >= windowBox.left && target.right + adjust <= windowBox.right) return;
      const stop = stops.find(({ card }) => card.contains(event.target));
      if (stop) goTo(stop, 'instant');
    });
  });
  measure();
}
