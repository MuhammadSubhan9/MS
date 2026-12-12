const search = document.querySelector('.insights-search');
const input = search.querySelector('input');
const clear = search.querySelector('.insights-search-clear');
const status = document.querySelector('.insights-search-status');
const share = document.querySelector('.insights-search-share');
const shareLabel = share.querySelector('span:last-child');
const copyStatus = document.querySelector('.insights-search-copy-status');
const featured = document.querySelector('.insights-features');
const topics = document.querySelector('.insights-topics');
const archive = document.querySelector('#insights-archive');
const archiveLink = document.querySelector('.insights-entry-links a[href="#insights-archive"]');

const words = text => text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) || [];
const sections = Array.from(document.querySelectorAll('[data-insight-search-group]'), section => ({
  section,
  articles: Array.from(section.querySelectorAll('[data-insight-search-item]'), item => ({
    item,
    text: words(item.textContent).join(' '),
  })),
}));

function filter() {
  const terms = words(input.value);
  const searching = terms.length > 0;
  clear.hidden = !input.value;
  share.hidden = !searching;
  if (featured) featured.hidden = searching;
  if (topics) topics.hidden = searching;
  archive.classList.toggle('insights-archive-search', searching);

  let matches = 0;
  let articleMatches = 0;
  for (const { section, articles } of sections) {
    const library = section.dataset.insightSearchGroup === 'query';
    if (!searching && library) {
      section.hidden = true;
      continue;
    }
    let visible = 0;
    for (const { item, text } of articles) {
      item.hidden = !terms.every(term => text.includes(term));
      if (!item.hidden) visible++;
    }
    section.hidden = visible === 0;
    matches += visible;
    if (!library) articleMatches += visible;
  }
  archive.hidden = searching && !articleMatches;

  status.textContent = !searching ? '' :
    matches === 0 ? 'No results match your search.' : matches === 1 ? '1 result found.' : matches + ' results found.';
}

let addressUpdate;
let copyFeedback;

function rememberSearch() {
  clearTimeout(addressUpdate);
  const url = new URL(location.href);
  const query = input.value.trim();
  const previous = history.state;
  if (!input.value && !previous?.insightsSearch && !url.searchParams.has('q')) return;
  if (query) url.searchParams.set('q', query);
  else url.searchParams.delete('q');
  const next = { ...previous };
  if (input.value) next.insightsSearch = { query: input.value, top: scrollY };
  else delete next.insightsSearch;
  if (url.href === location.href && previous?.insightsSearch?.query === next.insightsSearch?.query &&
      previous?.insightsSearch?.top === next.insightsSearch?.top) return;
  try { history.replaceState(next, '', url); }
  catch { /* The browser can keep the document in its back/forward cache. */ }
}

function restoreSearch() {
  const query = new URL(location.href).searchParams.get('q');
  const saved = history.state?.insightsSearch;
  const savedMatches = typeof saved?.query === 'string' && (query === null || saved.query.trim() === query);
  input.value = (savedMatches ? saved.query : query || '').slice(0, input.maxLength);
  filter();
  return savedMatches ? saved : null;
}

function resetCopyFeedback() {
  clearTimeout(copyFeedback);
  shareLabel.textContent = 'Copy search link';
  copyStatus.textContent = '';
}

function updateSearch() {
  resetCopyFeedback();
  filter();
}

function clearSearch() {
  input.value = '';
  updateSearch();
  rememberSearch();
}

input.addEventListener('input', () => {
  updateSearch();
  clearTimeout(addressUpdate);
  addressUpdate = setTimeout(rememberSearch, 220);
});
clear.addEventListener('click', () => {
  clearSearch();
  input.focus();
});
share.addEventListener('click', async () => {
  const query = input.value.trim();
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('q', query);
  rememberSearch();
  let message = 'Search link copied';
  try { await navigator.clipboard.writeText(url.href); }
  catch { message = 'Copy the address bar URL'; }
  if (input.value.trim() !== query) return;
  shareLabel.textContent = message;
  copyStatus.textContent = message;
  clearTimeout(copyFeedback);
  copyFeedback = setTimeout(resetCopyFeedback, 2400);
});
archiveLink.addEventListener('click', event => {
  if (input.value && !event.defaultPrevented && event.button === 0 &&
      !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) clearSearch();
});
document.addEventListener('click', event => {
  const result = event.target.closest?.('[data-insight-search-item] a');
  if (result && !event.defaultPrevented && event.button === 0 &&
      !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) rememberSearch();
});
window.addEventListener('pagehide', rememberSearch);
function returnToSearch() {
  clearTimeout(addressUpdate);
  resetCopyFeedback();
  const saved = restoreSearch();
  if (!input.value) return;
  const query = input.value;
  requestAnimationFrame(() => {
    if (input.value !== query) return;
    if (Number.isFinite(saved?.top)) {
      if (Math.abs(scrollY - saved.top) > 1) scrollTo({ top: saved.top, behavior: 'instant' });
    } else if (!location.hash) {
      search.closest('.insights-desk').scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  });
}

window.addEventListener('pageshow', returnToSearch);
window.addEventListener('popstate', returnToSearch);
restoreSearch();
search.hidden = false;
