document.documentElement.classList.add('js');
const button = document.querySelector('.menu');
const navigation = document.querySelector('.header-nav');
if (button && navigation) {
  const mobile = matchMedia('(max-width: 880px)');
  const expanded = () => button.getAttribute('aria-expanded') === 'true';
  function setMenu(open) {
    button.setAttribute('aria-expanded', String(open));
    navigation.hidden = !open && mobile.matches;
    navigation.inert = navigation.hidden;
  }
  function close() {
    if (expanded()) setMenu(false);
  }
  button.hidden = false;
  setMenu(false);
  button.addEventListener('click', () => setMenu(!expanded()));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expanded()) {
      close();
      button.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('.site-header')) close();
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.site-header')) close();
  });
  mobile.addEventListener('change', () => setMenu(false));
}
document.querySelector('[data-year]').textContent = new Date().getFullYear();

const home = document.querySelector('.home-page');
if (home) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || reducedMotion.matches) return;
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const destination = new URL(link.href);
    if (destination.origin !== location.origin || destination.pathname !== location.pathname ||
        destination.search !== location.search || !destination.hash) return;
    let id;
    try { id = decodeURIComponent(destination.hash.slice(1)); } catch { return; }
    const target = document.getElementById(id);
    if (!target || !home.contains(target)) return;
    event.preventDefault();
    if (location.hash !== destination.hash) history.pushState(null, '', destination.hash);
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
}

if (document.querySelector('.about-main')) {
  const followMovedSection = () => {
    if (/^#(?:courses|capabilities|course-[a-z0-9-]+)$/.test(location.hash)) {
      location.replace('/work/' + location.hash);
    }
  };
  followMovedSection();
  addEventListener('hashchange', followMovedSection);
}

for (const link of document.querySelectorAll('.media-link')) {
  const canTrack = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let frame = 0;
  link.addEventListener('pointermove', event => {
    if (!canTrack.matches || event.pointerType === 'touch') return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const bounds = link.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
      const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height));
      link.style.setProperty('--light-x', `${(x - .5) * 66}%`);
      link.style.setProperty('--light-y', `${(y - .5) * 66}%`);
      link.style.setProperty('--image-x', `${(0.5 - x) * 12}px`);
      link.style.setProperty('--image-y', `${(0.5 - y) * 10}px`);
    });
  }, { passive: true });
  function resetImagePosition() {
    cancelAnimationFrame(frame);
    for (const property of ['--light-x', '--light-y', '--image-x', '--image-y']) {
      link.style.removeProperty(property);
    }
  }
  link.addEventListener('pointerleave', resetImagePosition);
  link.addEventListener('pointercancel', resetImagePosition);
}
