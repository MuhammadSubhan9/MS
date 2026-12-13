import { isStudioPage } from './studio-config.js?v=3';

const stylesheet = '/studio-page.css?v=1';

export function renderStudioMenu(doc, pages, currentPath) {
  const nav = doc.querySelector('#navigation');
  if (!nav) return;
  let menu = nav.querySelector('.studio-site-menu');
  if (!pages.length) {
    if (menu) {
      menu.open = false;
      menu.hidden = true;
    }
    return;
  }
  if (!doc.querySelector('link[href="' + stylesheet + '"]')) {
    const css = doc.createElement('link');
    css.rel = 'stylesheet';
    css.href = stylesheet;
    doc.head.append(css);
  }
  if (!menu) {
    menu = doc.createElement('details');
    menu.className = 'studio-site-menu';
    const summary = doc.createElement('summary');
    summary.textContent = 'Pages';
    const links = doc.createElement('div');
    links.className = 'studio-site-menu-pages';
    menu.append(summary, links);
    const contact = nav.querySelector('.nav-contact');
    if (contact) contact.before(menu);
    else nav.append(menu);
    doc.addEventListener('click', event => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    doc.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.open && menu.contains(doc.activeElement)) {
        event.stopPropagation();
        menu.open = false;
        summary.focus();
      }
    }, true);
  }
  const links = pages.filter(({ path, title }) => isStudioPage(path) && typeof title === 'string').map(({ path, title }) => {
    const link = doc.createElement('a');
    link.href = path;
    link.textContent = title;
    if (path === currentPath) link.setAttribute('aria-current', 'page');
    return link;
  });
  menu.querySelector('.studio-site-menu-pages').replaceChildren(...links);
  menu.toggleAttribute('data-current', links.some(link => link.hasAttribute('aria-current')));
  menu.hidden = links.length === 0;
}

if (document.querySelector('#navigation') && new URLSearchParams(location.search).get('studio-preview') !== '1') {
  function loadMenu() {
    fetch('/api/studio-menu', { cache: 'no-store' }).then(response => response.ok ? response.json() : null)
      .then(result => {
        if (Array.isArray(result?.pages)) renderStudioMenu(document, result.pages, location.pathname);
      }).catch(() => {});
  }
  addEventListener('pageshow', event => { if (event.persisted) loadMenu(); });
  loadMenu();
}
