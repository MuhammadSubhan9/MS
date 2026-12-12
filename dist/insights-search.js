const search = document.querySelector('.insights-search');
const input = search.querySelector('input');
const clear = search.querySelector('.insights-search-clear');
const status = document.querySelector('.insights-search-status');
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

function rememberSearch() {
  const previous = history.state;
  if (!input.value && !previous?.insightsSearch) return;
  const next = { ...previous };
  if (input.value) next.insightsSearch = { query: input.value, top: scrollY };
  else delete next.insightsSearch;
  try { history.replaceState(next, ''); }
  catch { /* The browser can keep the document in its back/forward cache. */ }
}

function restoreSearch() {
  const saved = history.state?.insightsSearch;
  if (typeof saved?.query === 'string') input.value = saved.query;
  filter();
  return saved;
}

input.addEventListener('input', filter);
clear.addEventListener('click', () => {
  input.value = '';
  filter();
  rememberSearch();
  input.focus();
});
archiveLink.addEventListener('click', () => {
  if (!input.value) return;
  input.value = '';
  filter();
  rememberSearch();
});
document.addEventListener('click', event => {
  const result = event.target.closest?.('[data-insight-search-item] a');
  if (result && !event.defaultPrevented && event.button === 0 &&
      !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) rememberSearch();
});
window.addEventListener('pagehide', rememberSearch);
window.addEventListener('pageshow', () => {
  const saved = restoreSearch();
  if (typeof saved?.query !== 'string' || !Number.isFinite(saved.top)) return;
  requestAnimationFrame(() => {
    if (input.value === saved.query && Math.abs(scrollY - saved.top) > 1) {
      scrollTo({ top: saved.top, behavior: 'instant' });
    }
  });
});
restoreSearch();
search.hidden = false;
