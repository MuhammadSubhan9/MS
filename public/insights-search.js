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

input.addEventListener('input', filter);
clear.addEventListener('click', () => {
  input.value = '';
  filter();
  input.focus();
});
archiveLink.addEventListener('click', () => {
  if (!input.value) return;
  input.value = '';
  filter();
});
window.addEventListener('pageshow', filter);
filter();
search.hidden = false;
