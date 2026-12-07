import { readFile, readdir } from 'node:fs/promises';
import { escape, formatDate, image, safeLink } from './components.mjs';

const indexPath = '/insights/';
const indexDescription = 'Independent research and commentary on law, business, technology, aviation and other interests.';
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const insightPath = slug => indexPath + slug + '/';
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
  if (articles.length || drafts.length) return [...articles, ...drafts];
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
      const position = citations.get(part.cite);
      if (!position) throw new Error(`Unknown article reference: ${part.cite}`);
      return `<sup class="insights-citation"><a href="#insight-reference-${position}" aria-label="Reference ${position}">[${position}]</a></sup>`;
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

function renderBlock(block, citations) {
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
      <tbody>${cells.map(row => `<tr>${row.map(cell => `<td>${cell.html}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    return { html, text: [caption, ...headers, ...cells.flat().map(cell => cell.text)].join(' ') };
  }
  const { html, text } = inline(block.text, citations);
  switch (block.type) {
    case 'paragraph': return { text, html: `<p>${html}</p>` };
    case 'heading': return { text, html: `<h2>${html}</h2>` };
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
  const { title, slug, description, category, author = name, published, updated, body,
    cover, references = [], related = [], seo = {} } = article;
  const requiresDate = article.status === 'published' || published !== undefined;
  if (![title, description, category].every(isText) || typeof slug !== 'string' || !slugPattern.test(slug) || author !== name ||
      (requiresDate && !/^\d{4}-\d{2}-\d{2}$/.test(published)) ||
      (updated !== undefined && (!published || !/^\d{4}-\d{2}-\d{2}$/.test(updated) || updated < published)) ||
      !Array.isArray(body) || !body.length || !Array.isArray(references) ||
      !Array.isArray(related) || related.some(value => typeof value !== 'string' || !slugPattern.test(value))) {
    throw new Error(`Invalid Insight: ${slug || 'missing slug'}`);
  }
  for (const field of ['title', 'description', 'socialTitle', 'socialDescription']) {
    if (seo[field] !== undefined && !isText(seo[field])) throw new Error(`Invalid SEO ${field} for ${slug}`);
  }
  const publishedLabel = formatDate(published);
  const updatedLabel = updated && formatDate(updated);
  const coverMarkup = cover ? localImage(cover, { eager: true }) : '';
  if (seo.image) localImage(seo.image);
  const citations = new Map();
  const sources = references.map((source, index) => {
    const number = index + 1;
    if (source.id !== undefined) {
      if (!isText(source.id) || !slugPattern.test(source.id) || citations.has(source.id)) {
        throw new Error(`Invalid or duplicate article reference ID: ${slug}`);
      }
      citations.set(source.id, number);
    }
    const title = source.title || source.label;
    const date = source.date && /^\d{4}-\d{2}-\d{2}$/.test(source.date) ? formatDate(source.date) : source.date;
    if (!isText(title) || (source.author !== undefined && !isText(source.author)) ||
        (source.doi && !/^10\.\d{4,9}\/\S+$/.test(source.doi))) {
      throw new Error(`Invalid article reference: ${slug}`);
    }
    return `<li id="insight-reference-${number}">${source.author ? `${escape(source.author)}. ` : ''}<a href="${safeLink(source.url)}">${escape(title)}</a>${date ? ` (${escape(date)})` : ''}${source.doi ? `. <a class="insights-doi" href="${safeLink('https://doi.org/' + source.doi)}">DOI ${escape(source.doi)}</a>` : ''}</li>`;
  }).join('');
  const blocks = body.map(block => renderBlock(block, citations));
  const words = blocks.map(block => block.text).join(' ').match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || [];
  return { ...article, author, publishedLabel, updatedLabel, related, seo, coverMarkup, sources,
    bodyMarkup: blocks.map(block => block.html).join('\n'), minutes: Math.max(1, Math.ceil(words.length / 225)) };
}

function readingDetails(article) {
  const date = article.publishedLabel ? `<time datetime="${article.published}">${article.publishedLabel}</time><span aria-hidden="true"> · </span><span class="visually-hidden">, </span>` : '';
  return `${date}${article.minutes} min read`;
}

function articleLinks(articles) {
  return articles.map(article => `<li><article class="insights-entry">
    <div class="insights-entry-meta">
      <p class="insights-topic">${escape(article.category)}</p>
      <p>${readingDetails(article)}</p>
    </div>
    <div class="insights-entry-copy"><h2><a href="${insightPath(article.slug)}">${escape(article.title)}</a></h2>
      <p>${escape(article.description)}</p></div>
  </article></li>`).join('\n');
}

function articlePage(article, articles, authorPath) {
  const links = articles.filter(item => item !== article);
  const suggestions = [
    ...article.related.map(slug => links.find(item => item.slug === slug)).filter(Boolean),
    ...links.filter(item => item.category.toLowerCase() === article.category.toLowerCase()),
  ];
  const related = [...new Set(suggestions)].slice(0, 3);
  const byline = `<a href="${authorPath}" rel="author">${escape(article.author)}</a>`;
  return {
    path: insightPath(article.slug), label: article.title, title: article.seo.title && `${article.seo.title} | ${article.author}`,
    description: article.seo.description || article.description, type: 'article', insight: article,
    socialImage: article.seo.image || article.cover,
    socialTitle: article.seo.socialTitle, socialDescription: article.seo.socialDescription,
    body: `<div class="insights-page insights-detail">
      <nav class="insights-breadcrumb meta" aria-label="Breadcrumb"><a href="/">Home</a>
        <span aria-hidden="true">/</span><a href="${indexPath}">Insights</a></nav>
      <article>
        <header class="insights-article-heading">
          <p class="insights-topic">${escape(article.category)}</p>
          <h1>${escape(article.title)}</h1>
          <p class="lead">${escape(article.description)}</p>
          <div class="insights-byline meta">
            <p>By ${byline}</p>
            <p>${readingDetails(article)}</p>
            ${article.updatedLabel ? `<p>Updated <time datetime="${article.updated}">${article.updatedLabel}</time></p>` : ''}
          </div>
        </header>
        ${article.coverMarkup ? `<div class="insights-cover">${article.coverMarkup}</div>` : ''}
        <div class="insights-prose">${article.bodyMarkup}</div>
        ${article.sources ? `<section class="insights-references" aria-labelledby="insights-source-title">
          <h2 id="insights-source-title">References</h2><ol>${article.sources}</ol></section>` : ''}
      </article>
      ${related.length ? `<aside class="insights-related" aria-labelledby="insights-related-title">
        <h2 id="insights-related-title">Related insights</h2>
        <ul>${related.map(item => `<li><a href="${insightPath(item.slug)}">${escape(item.title)}</a></li>`).join('')}</ul>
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
  articles.sort((left, right) => (right.published || '').localeCompare(left.published || '') || left.slug.localeCompare(right.slug));
  return [{
    path: indexPath, label: 'Insights', description: indexDescription,
    body: `<div class="insights-page insights-index">
      <header class="insights-heading"><h1>Insights</h1><p class="lead">${indexDescription}</p></header>
      <ol class="insights-list" role="list" aria-label="${preview ? 'Articles in preview' : 'Published articles'}">${articleLinks(articles)}</ol>
    </div>`,
  }, ...articles.map(article => articlePage(article, articles, authorPath))];
}
