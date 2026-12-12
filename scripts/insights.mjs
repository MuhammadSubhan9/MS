import { readFile, readdir } from 'node:fs/promises';
import { action, escape, formatDate, icon, image, safeLink } from './components.mjs';

const indexPath = '/insights/';
const indexDescription = 'Independent research and commentary on law, business, technology, aviation and other interests.';
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const kinds = {
  guide: { directory: 'guides', label: 'Topic guide' },
  reference: { directory: 'reference', label: 'Reference' },
  comparison: { directory: 'comparisons', label: 'Comparison' },
};
const kindFor = value => Object.hasOwn(kinds, value) ? kinds[value] : null;
export const insightPath = article => indexPath + (kindFor(article.kind) ? kinds[article.kind].directory + '/' : '') + article.slug + '/';
const referencePath = indexPath + 'reference/';
const guidePath = indexPath + 'guides/';
const collectionFor = article => article.kind === 'guide' ? { path: guidePath, label: 'Topic guides' }
  : article.kind ? { path: referencePath, label: 'Reference library' } : null;
const topicId = category => category.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const topicOrder = ['Law & Business', 'Technology', 'Aviation', 'Personal Perspectives', 'Society & Innovation'];
const isText = value => typeof value === 'string' && Boolean(value.trim());

async function readArticles(directory) {
  const files = await readdir(directory, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  return Promise.all(files.filter(file => file.isFile() && file.name.endsWith('.json')).map(async file => {
    const article = JSON.parse(await readFile(new URL(file.name, directory), 'utf8'));
    if (article?.slug !== file.name.slice(0, -5)) throw new Error(`Insight slug must match ${file.name}`);
    return article;
  }));
}

export async function loadInsights({ preview = false } = {}) {
  const directory = new URL('../content/insights/', import.meta.url);
  const articles = await readArticles(directory);
  if (!preview) return articles;
  const drafts = await readArticles(new URL('drafts/', directory));
  if (articles.length || drafts.length) {
    const released = new Set(articles.filter(article => article.status === 'published').map(article => article.slug));
    return [...articles, ...drafts.filter(draft => !released.has(draft.slug))];
  }
  return JSON.parse(await readFile(new URL('../tests/insights-fixtures.json', import.meta.url), 'utf8'));
}

function inline(content, citations) {
  const parts = Array.isArray(content) ? content : [content];
  const text = parts.map(part => typeof part === 'string' ? part : part?.cite ? '' : part?.text);
  if (!text.some(isText) || text.some(part => typeof part !== 'string')) throw new Error('Missing or invalid article text');
  return {
    text: text.join(''),
    html: parts.map(part => {
      if (typeof part === 'string') return escape(part);
      if (!part.cite) return `<a href="${safeLink(part.url)}">${escape(part.text)}</a>`;
      const source = citations.get(part.cite);
      if (!source) throw new Error(`Unknown article reference: ${part.cite}`);
      if (part.direct) {
        const date = source.date || (source.checked ? 'checked ' + formatDate(source.checked) : '');
        if (!date || !source.author) throw new Error(`Direct article references need a publisher and date: ${part.cite}`);
        return ` <a class="insights-source-link" href="${safeLink(source.url)}" aria-label="Source: ${escape(source.title)} (${escape(date)})">${escape(source.author)}<span> · ${escape(date)}</span></a>`;
      }
      return `<sup class="insights-citation"><a href="#insight-reference-${source.number}" aria-label="Reference ${source.number}">[${source.number}]</a></sup>`;
    }).join(''),
  };
}

function localImage(asset, options) {
  if (!asset?.src?.startsWith('/') || asset.src.startsWith('//') ||
      asset.sources?.some(source => !source.src?.startsWith('/') || source.src.startsWith('//'))) {
    throw new Error('Article images must be local public assets');
  }
  return image(asset, options);
}

function renderBlock(block, citations, headingId) {
  if (block.type === 'example') {
    if (!isText(block.caption)) throw new Error('An example needs a caption');
    const { html, text } = inline(block.text, citations);
    return { text: block.caption + ' ' + text, html: `<figure class="insights-example"><figcaption>${escape(block.caption)}</figcaption><p>${html}</p></figure>` };
  }
  if (block.type === 'explainer') {
    const { caption, items, note, ordered = false } = block;
    if (!isText(caption) || !Array.isArray(items) || items.length < 2 || items.length > 4 ||
        items.some(item => !isText(item?.label) || !isText(item.text)) ||
        (note !== undefined && !isText(note)) || typeof ordered !== 'boolean') {
      throw new Error('Explainers need a caption and two to four labelled items');
    }
    const list = ordered ? 'ol' : 'ul';
    return {
      text: [caption, ...items.flatMap(item => [item.label, item.text]), note].filter(Boolean).join(' '),
      html: `<figure class="insights-explainer">
        <figcaption>${escape(caption)}</figcaption>
        <${list} role="list">${items.map(item => `<li><strong>${escape(item.label)}</strong><span>${escape(item.text)}</span></li>`).join('')}</${list}>
        ${note ? `<p>${escape(note)}</p>` : ''}
      </figure>`,
    };
  }
  if (block.type === 'image') {
    return { html: localImage(block.image), text: block.image.caption || '' };
  }
  if (block.type === 'table') {
    const { caption, headers, rows } = block;
    if (!isText(caption) || !Array.isArray(headers) || !headers.length || !headers.every(isText) ||
        !Array.isArray(rows) || !rows.length || rows.some(row => !Array.isArray(row) || row.length !== headers.length)) {
      throw new Error('Tables need a caption, column headings and rows of the same length');
    }
    const cells = rows.map(row => row.map(cell => inline(cell, citations)));
    const html = `<div class="insights-table" role="region" aria-label="${escape(caption)}" tabindex="0">
      <table><caption>${escape(caption)}</caption><thead><tr>${headers.map(text => `<th scope="col">${escape(text)}</th>`).join('')}</tr></thead>
      <tbody>${cells.map(row => `<tr>${row.map((cell, index) => block.rowHeaders && index === 0 ?
        `<th scope="row">${cell.html}</th>` : `<td>${cell.html}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    return { html, text: [caption, ...headers, ...cells.flat().map(cell => cell.text)].join(' ') };
  }
  const { html, text } = inline(block.text, citations);
  switch (block.type) {
    case 'paragraph': {
      if (!block.note) return { text, html: `<p>${html}</p>` };
      if (!isText(block.note.term)) throw new Error('A definition needs a term');
      const note = inline(block.note.text, citations);
      return {
        text: text + ' ' + block.note.term + ' ' + note.text,
        html: `<div class="insights-annotated"><p>${html}</p><dl class="insights-definition"><dt>${escape(block.note.term)}</dt><dd>${note.html}</dd></dl></div>`,
      };
    }
    case 'heading': return { text, html: `<h2 id="${headingId}">${html}</h2>` };
    case 'quote':
      return {
        text,
        html: `<figure class="insights-quote"><blockquote><p>${html}</p></blockquote>
          ${block.attribution ? `<figcaption>${inline(block.attribution, citations).html}</figcaption>` : ''}</figure>`,
      };
    default: throw new Error(`Unsupported article block: ${block.type}`);
  }
}

function prepareArticle(article, name) {
  const { title, slug, description, category, author = name, published, archiveDate, updated, body,
    cover, featured, kind, answer, references = [], related = [], seo = {} } = article;
  const requiresDate = article.status === 'published' || published !== undefined;
  if (![title, description, category].every(isText) || typeof slug !== 'string' || !slugPattern.test(slug) || author !== name ||
      (requiresDate && !/^\d{4}-\d{2}-\d{2}$/.test(published)) ||
      (archiveDate !== undefined && (!published || !/^\d{4}-\d{2}-\d{2}$/.test(archiveDate) || archiveDate > published)) ||
      (updated !== undefined && (!published || !/^\d{4}-\d{2}-\d{2}$/.test(updated) || updated < published)) ||
      !Array.isArray(body) || !body.length || !Array.isArray(references) || !topicId(category) ||
      (kind !== undefined && (!kindFor(kind) || answer === undefined || featured !== undefined)) ||
      (featured !== undefined && (!Number.isInteger(featured) || featured < 1 || featured > 3)) ||
      !Array.isArray(related) || related.some(value => typeof value !== 'string' || !slugPattern.test(value))) {
    throw new Error(`Invalid Insight: ${slug || 'missing slug'}`);
  }
  for (const field of ['title', 'description', 'socialTitle', 'socialDescription']) {
    if (seo[field] !== undefined && !isText(seo[field])) throw new Error(`Invalid SEO ${field} for ${slug}`);
  }
  const displayDate = archiveDate || published;
  const publishedLabel = formatDate(published);
  const displayDateLabel = archiveDate ? formatDate(archiveDate) : publishedLabel;
  const updatedLabel = updated && formatDate(updated);
  const coverMarkup = cover ? localImage(cover, { eager: true, sizes: '(max-width: 920px) 92vw, 1040px' }) : '';
  if (seo.image) localImage(seo.image);
  const citations = new Map();
  const sources = references.map((source, index) => {
    const number = index + 1;
    const title = source.title || source.label;
    const date = source.date && /^\d{4}-\d{2}-\d{2}$/.test(source.date) ? formatDate(source.date) : source.date;
    if (!isText(title) || (source.author !== undefined && !isText(source.author)) ||
        (source.checked !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(source.checked)) ||
        (source.doi && !/^10\.\d{4,9}\/\S+$/.test(source.doi))) {
      throw new Error(`Invalid article reference: ${slug}`);
    }
    if (source.id !== undefined) {
      if (!isText(source.id) || !slugPattern.test(source.id) || citations.has(source.id)) {
        throw new Error(`Invalid or duplicate article reference ID: ${slug}`);
      }
      citations.set(source.id, { ...source, number, title, date });
    }
    const sourceDate = date || (source.checked ? 'checked ' + formatDate(source.checked) : '');
    return `<li id="insight-reference-${number}">${source.author ? `<span class="insights-reference-publisher">${escape(source.author)}</span>. ` : ''}<a class="insights-reference-title" href="${safeLink(source.url)}">${escape(title)}</a>${sourceDate ? ` (<span class="insights-reference-date">${escape(sourceDate)}</span>)` : ''}${source.doi ? `. <a class="insights-doi" href="${safeLink('https://doi.org/' + source.doi)}">DOI ${escape(source.doi)}</a>` : ''}</li>`;
  }).join('');
  const headings = [];
  const blocks = body.map(block => {
    const id = block.type === 'heading' ? 'insight-section-' + (headings.length + 1) : undefined;
    const rendered = renderBlock(block, citations, id);
    if (id) headings.push({ id, text: rendered.text });
    return rendered;
  });
  const standfirst = answer === undefined ? null : inline(answer, citations);
  const words = [standfirst?.text, ...blocks.map(block => block.text)].join(' ').match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || [];
  return { ...article, author, displayDate, displayDateLabel, updatedLabel, related, seo, coverMarkup, sources, headings, topic: topicId(category),
    standfirst, bodyMarkup: blocks.map(block => block.html).join('\n'), minutes: Math.max(1, Math.ceil(words.length / 225)) };
}

function readingDetails(article) {
  const archiveLabel = article.archiveDate ? 'Archive ' : '';
  const date = article.displayDate ? `${archiveLabel}<time datetime="${article.displayDate}">${article.displayDateLabel}</time><span aria-hidden="true"> · </span><span class="visually-hidden">, </span>` : '';
  return `${date}${article.minutes} min read`;
}

function articleCard(article, { heading = 'h3', short = false, compact = false } = {}) {
  const sizes = compact ? '(max-width: 520px) 88px, 152px' : '(max-width: 560px) 92vw, (max-width: 850px) 44vw, 350px';
  const media = article.cover ? localImage({ ...article.cover, caption: undefined }, { sizes, decorative: true }) : '';
  return `<article class="insights-card" data-topic="${article.topic}">
    ${media ? `<div class="insights-card-image" aria-hidden="true">${media}</div>` : ''}
    <div class="insights-card-copy">
      <p class="insights-topic">${escape(article.kind ? kinds[article.kind].label : article.category)}</p>
      <${heading}><a href="${insightPath(article)}">${escape(article.title)}</a></${heading}>
      ${short ? '' : `<p class="insights-card-deck">${escape(article.description)}</p>`}
      <p class="insights-card-meta">${readingDetails(article)}</p>
    </div>
  </article>`;
}

export function insightEntryLinks(paths, { localArticles = false } = {}) {
  const entries = [
    [referencePath, localArticles ? 'Reference library' : 'Look up a question'],
    [guidePath, localArticles ? 'Topic guides' : 'Explore a topic'],
  ].filter(([path]) => paths.includes(path));
  if (!entries.length && !localArticles) return '';
  entries.push(localArticles ? ['#insights-archive', 'Article archive'] : [indexPath + '#insights-archive', 'Browse articles']);
  return `<nav class="insights-entry-links" aria-label="Ways to read Insights"><ul role="list">
    ${entries.map(([path, label]) => `<li><a href="${path}">${label}</a></li>`).join('')}
  </ul></nav>`;
}

function libraryItems(entries, { search = false } = {}) {
  return `<ul class="insights-library-list" role="list">${entries.map(article => `<li${search ? ' data-insight-search-item' : ''}>
    <p class="insights-library-type">${escape(kinds[article.kind].label)} <span>· ${escape(article.category)}</span></p>
    <h3><a href="${insightPath(article)}">${escape(article.title)}</a></h3>
    <p>${escape(article.description)}</p>
  </li>`).join('')}</ul>`;
}

function collectionPage(path, label, description, groups) {
  return { path, label, description, body: `<div class="insights-page insights-collection">
    <nav class="insights-breadcrumb meta" aria-label="Breadcrumb"><a href="/">Home</a>
      <span aria-hidden="true">/</span><a href="${indexPath}">Insights</a></nav>
    <header class="insights-heading"><h1>${label}</h1><p class="lead">${description}</p></header>
    ${groups.filter(([, entries]) => entries.length).map(([title, entries]) => `<section class="insights-library-group">
      <h2>${escape(title)}</h2>${libraryItems(entries)}
    </section>`).join('')}
  </div>` };
}

function groupByTopic(items) {
  const categories = [...new Set([...topicOrder, ...items.map(item => item.category)])];
  return categories.map(category => [category, items.filter(item => item.category === category)]);
}

function openingStory(lead) {
  const art = lead?.cover ? localImage(lead.cover, {
    eager: true, sizes: '(max-width: 760px) calc(100vw - 40px), (max-width: 1300px) 54vw, 700px',
  }) : '';
  return `<section class="insights-opening" aria-labelledby="insights-title" data-header-surface="dark">
    <div class="container insights-opening-grid${art ? ' insights-opening-with-art' : ''}">
      <header class="insights-masthead">
        <h1 id="insights-title">Insights</h1>
        <p>Independent research and commentary on law, business, technology, aviation and society.</p>
      </header>
      ${lead ? `<article class="insights-lead">
        <p class="insights-lead-section">${escape(lead.category)}</p>
        <h2>${escape(lead.title)}</h2>
        <p class="insights-lead-deck">${escape(lead.description)}</p>
        ${action(insightPath(lead), 'Read the article', 'action-link insights-lead-link', 'on ' + lead.title)}
      </article>` : ''}
      ${art ? `<div class="insights-opening-art">${art}</div>` : ''}
    </div>
  </section>`;
}

function indexMarkup(articles, collections, preview) {
  const [lead = articles.find(article => article.cover) || articles[0], ...featured] = articles
    .filter(article => article.featured).sort((left, right) => left.featured - right.featured);
  const topics = groupByTopic(articles).filter(([, entries]) => entries.length)
    .map(([category, items]) => ({ category, id: topicId(category), items }));
  return `<div class="insights-page insights-index">
    ${openingStory(lead)}
    <div class="container insights-edition">
      <div class="insights-desk" id="insights-search">
        ${insightEntryLinks(collections.paths, { localArticles: true })}
        <div class="insights-search" role="search" aria-label="Insights" hidden>
          <label class="visually-hidden" for="insights-query">Search Insights</label>
          <div class="insights-search-field">
            <span class="insights-search-icon" aria-hidden="true"></span>
            <input id="insights-query" type="search" placeholder="Search Insights" maxlength="160" aria-controls="${collections.items.length ? 'insights-library-results ' : ''}insights-archive">
            <button class="insights-search-clear" type="button" aria-label="Clear search" hidden>${icon('x')}</button>
          </div>
        </div>
      </div>
      <div class="insights-search-meta">
        <p class="insights-search-status" role="status"></p>
        <button type="button" class="insights-search-share" hidden>${icon('link-simple')}<span>Copy search link</span></button>
        <p class="visually-hidden insights-search-copy-status" role="status"></p>
      </div>
      ${collections.items.length ? `<section id="insights-library-results" class="insights-library-group" data-insight-search-group="query" hidden>
        <h2>Guides and reference</h2>${libraryItems(collections.items, { search: true })}
      </section>` : ''}
      ${featured.length ? `<section class="insights-features" aria-labelledby="insights-featured-title">
        <h2 id="insights-featured-title">Also featured</h2>
        <div class="insights-feature-picks">${featured.map(article => articleCard(article, { compact: true })).join('')}</div>
      </section>` : ''}
      <section class="insights-archive" id="insights-archive" aria-labelledby="insights-archive-title">
        <h2 id="insights-archive-title">Article archive</h2>
        <div class="insights-archive-layout">
          ${topics.length ? `<nav class="insights-topics" aria-label="Browse by topic">
            <ul role="list">${topics.map(topic => `<li><a href="#topic-${topic.id}">${escape(topic.category)}</a></li>`).join('')}</ul>
          </nav>` : ''}
          <div class="insights-topic-list">
            ${topics.map(topic => `<section class="insights-topic-section" id="topic-${topic.id}" data-topic="${topic.id}" aria-labelledby="title-${topic.id}" data-insight-search-group>
              <h3 id="title-${topic.id}">${escape(topic.category)}</h3>
              <ol class="insights-archive-stories" role="list" aria-label="${preview ? 'Articles in preview' : 'Published articles'}">
              ${topic.items.map(article => `<li data-insight-search-item>${articleCard(article, { heading: 'h4', compact: true })}</li>`).join('')}
              </ol>
            </section>`).join('')}
          </div>
        </div>
      </section>
    </div>
  </div>`;
}

function articlePage(article, articles, authorPath) {
  const links = articles.filter(item => item !== article);
  const collection = collectionFor(article);
  const categoryPath = !article.kind || articles.some(item => !item.kind && item.topic === article.topic)
    ? indexPath + '#topic-' + article.topic : collection.path;
  const suggestions = [
    ...article.related.map(slug => links.find(item => item.slug === slug)).filter(Boolean),
    ...links.filter(item => item.kind === article.kind && item.category.toLowerCase() === article.category.toLowerCase()),
  ];
  const related = [...new Set(suggestions)].slice(0, 3);
  const byline = `<a href="${authorPath}" rel="author">${escape(article.author)}</a>`;
  return {
    path: insightPath(article), label: article.title, title: article.seo.title && `${article.seo.title} | ${article.author}`,
    description: article.seo.description || article.description, type: 'article', insight: article, authorPath, collection,
    socialImage: article.seo.image || article.cover,
    socialTitle: article.seo.socialTitle, socialDescription: article.seo.socialDescription,
    body: `<div class="insights-page insights-detail" data-topic="${article.topic}">
      <nav class="insights-breadcrumb meta" aria-label="Breadcrumb"><a href="/">Home</a>
        <span aria-hidden="true">/</span><a href="${indexPath}">Insights</a>
        ${collection ? `<span aria-hidden="true">/</span><a href="${collection.path}">${collection.label}</a>` : ''}</nav>
      <article>
        <header class="insights-article-heading">
          <p class="insights-topic"><a href="${categoryPath}">${escape(article.category)}</a></p>
          <h1>${escape(article.title)}</h1>
          <p class="insights-standfirst${article.standfirst ? ' insights-answer' : ''}">${article.standfirst?.html || escape(article.description)}</p>
          <div class="insights-byline meta">
            <p>By ${byline}</p>
            <p>${readingDetails(article)}</p>
            ${article.updatedLabel ? `<p>Updated <time datetime="${article.updated}">${article.updatedLabel}</time></p>` : ''}
          </div>
        </header>
        ${article.coverMarkup ? `<div class="insights-cover">${article.coverMarkup}</div>` : ''}
        <div class="insights-reader">
          ${article.headings.length > 2 ? `<nav class="insights-contents" aria-label="On this page">
            <p>On this page</p><ul role="list">
              ${article.headings.map(heading => `<li><a href="#${heading.id}">${escape(heading.text)}</a></li>`).join('')}
              ${article.sources ? '<li><a href="#insights-source-title">References</a></li>' : ''}
            </ul>
          </nav>` : ''}
          <div class="insights-reading-column">
            <div class="insights-prose">${article.bodyMarkup}</div>
            ${article.sources ? `<section class="insights-references" aria-labelledby="insights-source-title">
              <h2 id="insights-source-title">References</h2><ol>${article.sources}</ol></section>
              <dialog id="insights-source-preview" class="insights-source-preview" aria-labelledby="insights-preview-title" popover>
                <button class="insights-preview-close" type="button" aria-label="Close source preview">${icon('x')}</button>
                <p id="insights-preview-title"></p>
                <p class="insights-preview-meta"></p>
                <a class="insights-preview-link" target="_blank" rel="noopener noreferrer">Open source${icon('arrow-up-right')}<span class="visually-hidden"> in a new tab</span></a>
              </dialog>` : ''}
          </div>
        </div>
      </article>
      ${related.length ? `<aside class="insights-related" aria-labelledby="insights-related-title">
        <h2 id="insights-related-title">Related insights</h2>
        <ul class="insights-grid" role="list">${related.map(item => `<li>${articleCard(item, { short: true })}</li>`).join('')}</ul>
      </aside>` : ''}
    </div>`,
  };
}

export function createInsights(data, { preview = false, authorPath = '/' } = {}) {
  const slugs = new Set();
  const titles = new Set(['insights']);
  const descriptions = new Set([indexDescription.toLowerCase()]);
  const articles = [];
  for (const article of data.insights || []) {
    if (article.status !== 'draft' && article.status !== 'published') throw new Error(`Invalid Insight status: ${article.slug}`);
    if (article.status === 'draft' && !preview) continue;
    const record = prepareArticle(article, data.name);
    const title = (record.seo.title || record.title).trim().toLowerCase();
    const description = (record.seo.description || record.description).trim().toLowerCase();
    if (slugs.has(record.slug) || titles.has(title) || descriptions.has(description)) {
      throw new Error(`Duplicate Insight slug, title or description: ${record.slug}`);
    }
    slugs.add(record.slug);
    titles.add(title);
    descriptions.add(description);
    articles.push(record);
  }
  if (!articles.length) return [];
  articles.sort((left, right) => (right.displayDate || '').localeCompare(left.displayDate || '') || left.slug.localeCompare(right.slug));
  const guides = articles.filter(article => article.kind === 'guide');
  const reference = articles.filter(article => article.kind === 'reference');
  const comparisons = articles.filter(article => article.kind === 'comparison');
  const collections = [];
  if (reference.length || comparisons.length) collections.push(collectionPage(referencePath, 'Reference library',
    'Short answers, worked examples and comparisons across law, business, technology and aviation.',
    groupByTopic([...reference, ...comparisons])));
  if (guides.length) collections.push(collectionPage(guidePath, 'Topic guides',
    'Start with a topic and follow it in order, from the main ideas to the details that change the answer.',
    groupByTopic(guides)));
  return [{
    path: indexPath, label: 'Insights', description: indexDescription,
    body: indexMarkup(articles.filter(article => !article.kind), {
      paths: collections.map(page => page.path), items: [...guides, ...reference, ...comparisons],
    }, preview),
  }, ...collections, ...articles.map(article => articlePage(article, articles, authorPath))];
}
