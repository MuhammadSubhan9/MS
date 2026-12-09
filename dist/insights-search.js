const search = document.querySelector('.insights-search');
const input = search.querySelector('input');
const status = search.querySelector('[role="status"]');
const featured = document.querySelector('.insights-features');
const topics = document.querySelector('.insights-topics');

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
  if (featured) featured.hidden = searching;
  topics.hidden = searching;

  let matches = 0;
  for (const { section, articles } of sections) {
    if (!searching && section.dataset.insightSearchGroup === 'query') {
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
  }

  status.textContent = !searching ? '' :
    matches === 0 ? 'No results match your search.' : matches === 1 ? '1 result found.' : matches + ' results found.';
}

input.addEventListener('input', filter);
window.addEventListener('pageshow', filter);
filter();
search.hidden = false;
