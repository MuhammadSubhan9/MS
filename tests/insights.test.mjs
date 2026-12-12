import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { createInsights } from '../scripts/insights.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const fixtures = JSON.parse(await readFile(new URL('./insights-fixtures.json', import.meta.url), 'utf8'));
const [layout, note, commentary] = fixtures;
const author = 'Muhammad Subhan';
const publicOrigin = 'https://msubhan.me';
const jsonLd = markup => JSON.parse(markup.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];

test('Insights reads the approved article blocks and calculates reading time', () => {
  const longText = Array(226).fill('word').join(' ');
  const article = { ...layout, status: 'published', body: [
    { type: 'paragraph', text: longText },
    { type: 'heading', text: 'Section' },
    { type: 'paragraph', text: ['Text <script>', { text: 'Experiences', url: '/work/' }] },
    { type: 'image', image: layout.cover },
    ...layout.body.filter(block => ['quote', 'table'].includes(block.type)),
  ] };
  const pages = createInsights({ name: author, insights: [note, { ...commentary, status: 'published' }, article] }, { authorPath: '/about/' });
  assert.deepEqual(pages.map(page => page.path), ['/insights/', '/insights/long-form-layout-fixture/', '/insights/short-commentary-fixture/']);
  assert.match(pages[0].body, /<ol[^>]*aria-label="Published articles"/);
  assert.match(pages[0].body, /2 min read/);
  assert.match(pages[0].body, /class="insights-card-image" aria-hidden="true">\s*<figure><div class="media-window"><img[^>]+alt=""/);
  assert.match(pages[1].body, /class="insights-cover">\s*<figure><div class="media-window"><img[^>]+alt="[^"]+"/);
  assert.match(pages[1].body, /<a href="\/about\/" rel="author">Muhammad Subhan<\/a>/);
  assert.match(pages[1].body, /<h2 id="insight-section-1">Section<\/h2>/);
  assert.match(pages[1].body, /<blockquote>/);
  assert.match(pages[1].body, /<caption>[^<]+<\/caption>/);
  assert.match(pages[1].body, /<th scope="col">Component<\/th>/);
  assert.match(pages[1].body, /<img[^>]+alt="[^"]+"[^>]+loading="lazy"/);
  assert.match(pages[1].body, /&lt;script&gt;<a href="\/work\/">Experiences<\/a>/);
  assert.match(pages[1].body, /Related insights/);
  assert.match(pages[1].body, /References/);
  assert.doesNotMatch(pages[0].body + pages[1].body, /field-note-fixture|<script>/);
});

test('Insights rejects collisions, invalid dates, unsafe links and malformed tables', () => {
  const article = { ...note, status: 'published' };
  const render = (...insights) => createInsights({ name: author, insights });
  assert.throws(() => render(article, { ...article, slug: 'copy' }), /Duplicate Insight/);
  assert.throws(() => render({ ...article, published: '2026-02-30' }), /Invalid publication date/);
  assert.throws(() => render({ ...article, updated: '2026-01-01' }), /Invalid Insight/);
  assert.throws(() => render({ ...article, published: '2026-11-31', archiveDate: '2026-10-15' }), /Invalid publication date/);
  assert.throws(() => render({ ...article, archiveDate: '2026-02-30' }), /Invalid publication date/);
  assert.throws(() => render({ ...article, archiveDate: '2030-01-01' }), /Invalid Insight/);
  assert.throws(() => render({ ...article, author: 'Other' }), /Invalid Insight/);
  assert.throws(() => render({ ...article, body: [{ type: 'paragraph', text: [{ text: 'unsafe', url: 'javascript:alert(1)' }] }] }), /Unsupported URL/);
  assert.throws(() => render({ ...article, body: [{ type: 'table', caption: 'Table', headers: ['One'], rows: [['One', 'Two']] }] }), /column headings/);
});

test('The actual build keeps drafts private and publishes article metadata only after approval', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'portfolio-insights-test-'));
  try {
    await Promise.all(['scripts', 'public', 'content'].map(name =>
      cp(join(root, name), join(scratch, name), {
        recursive: true, filter: source => resolve(source) !== resolve(root, 'content/insights'),
      })));
    const articleDir = join(scratch, 'content', 'insights');
    await mkdir(join(articleDir, 'drafts'), { recursive: true });
    const articleFile = join(articleDir, layout.slug + '.json');
    const draftOnly = join(articleDir, 'drafts', note.slug + '.json');
    await writeFile(articleFile, JSON.stringify(layout));
    await writeFile(draftOnly, JSON.stringify({ ...note, status: 'published' }));
    const { build } = await import(pathToFileURL(join(scratch, 'scripts', 'build.mjs')));
    const read = (output, relative) => readFile(join(output, relative), 'utf8');
    const before = await build();
    assert.doesNotMatch(await read(before.output, 'index.html'), /\/insights\/|insights(?:\.[a-f0-9]{12})?\.css/);
    const journey = await read(before.output, 'journey/index.html');
    assert.match(journey, /especially interested in corporate transactions and/);
    assert.doesNotMatch(journey, /href="\/insights\//);
    assert.ok(!(await readdir(before.output)).some(name => /^insights\.[a-f0-9]{12}\.css$/.test(name)));
    for (const file of ['insights/index.html', 'insights.css']) {
      await assert.rejects(read(before.output, file), { code: 'ENOENT' });
    }
    assert.doesNotMatch(await read(before.output, 'sitemap.xml'), /\/insights\//);
    assert.doesNotMatch(await read(before.output, 'indexnow-manifest.json'), /\/insights\//);

    const preview = await build({ insightsPreview: true });
    const previewArticle = await read(preview.output, 'insights/' + layout.slug + '/index.html');
    assert.match(previewArticle, /noindex,nofollow/);
    assert.doesNotMatch(previewArticle, /rel="canonical"|application\/ld\+json|data-ga4-id/);
    assert.match(await read(preview.output, 'insights/index.html'), /field-note-fixture/);
    assert.equal(await read(preview.output, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
    await assert.rejects(read(preview.output, 'sitemap.xml'), { code: 'ENOENT' });

    const seo = { title: 'Article search title', description: 'Article search description',
      socialTitle: 'Article share title', socialDescription: 'Article share description' };
    await writeFile(articleFile, JSON.stringify({ ...layout, status: 'published', archiveDate: '2026-10-16', seo, related: [note.slug] }));
    const localCopy = join(articleDir, 'drafts', layout.slug + '.json');
    await writeFile(localCopy, JSON.stringify({ ...layout, title: 'Retained working copy', status: 'draft', published: undefined, updated: undefined }));
    const afterApproval = await build({ insightsPreview: true });
    assert.doesNotMatch(await read(afterApproval.output, 'insights/index.html'), /Retained working copy/);
    const { output } = await build();
    const articlePath = 'insights/' + layout.slug + '/';
    const canonical = publicOrigin + '/' + articlePath;
    const indexUrl = publicOrigin + '/insights/';
    const html = await read(output, articlePath + 'index.html');
    const index = await read(output, 'insights/index.html');
    const styleMatch = index.match(/<link rel="stylesheet" href="\/(insights\.[a-f0-9]{12}\.css)">/);
    assert.ok(styleMatch, 'The Insights index links to its versioned stylesheet');
    const stylesheet = await read(output, styleMatch[1]);
    const digest = createHash('sha256').update(stylesheet).digest('hex').slice(0, 12);
    assert.equal(styleMatch[1], 'insights.' + digest + '.css');
    assert.ok(html.includes('href="/' + styleMatch[1] + '"'));
    assert.equal((await read(output, 'insights.css')).replace(/\r\n/g, '\n'), stylesheet);
    const navigation = index.match(/<nav class="nav"[^>]+>(.*?)<\/nav>/s)[1];
    assert.match(navigation, /href="\/work\/".*href="\/insights\/".*href="\/writing\/"/s);
    assert.match(index, /<h1 id="insights-title">Insights<\/h1>/);
    assert.match(index, /rel="canonical" href="https:\/\/msubhan\.me\/insights\/"/);
    assert.doesNotMatch(index + html, /field-note-fixture|Related insights|github\.com/i);
    assert.match(html, /<title>Article search title \| Muhammad Subhan<\/title>/);
    assert.match(html, /content="Article search description"/);
    assert.match(html, /property="og:title" content="Article share title"/);
    assert.match(html, /name="twitter:description" content="Article share description"/);
    assert.match(html, /property="og:type" content="article"/);
    assert.match(html, /property="og:image" content="https:\/\/msubhan\.me\/images\/forum-1280\.webp"/);
    assert.ok(html.includes(`rel="canonical" href="${canonical}"`));
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    const [article, breadcrumb] = jsonLd(html);
    assert.equal(article['@type'], 'Article');
    assert.equal(article.mainEntityOfPage['@id'], canonical);
    assert.equal(article.author['@id'], jsonLd(await read(output, 'index.html'))[1]['@id']);
    assert.equal(article.datePublished, layout.published);
    assert.match(html, /Archive <time datetime="2026-10-16">16 October 2026<\/time>/);
    assert.match(index, /Archive <time datetime="2026-10-16">16 October 2026<\/time>/);
    assert.ok(html.includes('property="article:published_time" content="' + layout.published + '"'));
    assert.equal(article.dateModified, layout.updated);
    assert.equal(breadcrumb['@type'], 'BreadcrumbList');
    assert.deepEqual(breadcrumb.itemListElement.map(item => item.item), [publicOrigin + '/', indexUrl, canonical]);
    const sitemap = await read(output, 'sitemap.xml');
    const manifest = JSON.parse(await read(output, 'indexnow-manifest.json'));
    for (const url of [indexUrl, canonical]) {
      assert.ok(sitemap.includes(`<loc>${url}</loc>`));
      assert.ok(manifest[url]);
    }
    assert.doesNotMatch(sitemap + JSON.stringify(manifest), /field-note-fixture/);
    await assert.rejects(read(output, 'insights/' + note.slug + '/index.html'), { code: 'ENOENT' });
    await writeFile(articleFile, JSON.stringify({ ...layout, status: 'published', seo: { title: 'About' } }));
    await assert.rejects(build(), /Duplicate page title or description: \/insights\//);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('Undated drafts keep their reading time and numbered citations in private preview', () => {
  const article = {
    ...note, status: 'draft', published: undefined, updated: undefined,
    body: [{ type: 'paragraph', text: ['A claim ', { cite: 'study' }, ' and its context ', { cite: 'policy' }, '.'] }],
    references: [
      { id: 'study', author: 'Research team', title: 'Published study', date: '2024-04-02',
        url: 'https://example.org/study', doi: '10.1234/study' },
      { id: 'policy', title: 'Policy details', url: 'https://example.org/policy' },
    ],
  };
  const render = (entry, preview = true) => createInsights({ name: author, insights: [entry] }, { preview });
  assert.deepEqual(render(article, false), []);
  const [index, page] = render(article);
  assert.doesNotMatch(index.body + page.body, /<time\b/);
  assert.match(page.body, /1 min read/);
  assert.match(page.body, /href="#insight-reference-1" aria-label="Reference 1">\[1\]/);
  assert.match(page.body, /href="#insight-reference-2" aria-label="Reference 2">\[2\]/);
  assert.match(page.body, /id="insight-reference-1"><span class="insights-reference-publisher">Research team<\/span>\. <a class="insights-reference-title" href="https:\/\/example\.org\/study">Published study<\/a> \(<span class="insights-reference-date">2 April 2024<\/span>\)/);
  assert.match(page.body, /href="https:\/\/doi\.org\/10\.1234\/study"/);
  assert.throws(() => render({ ...article, references: article.references.slice(1) }), /Unknown article reference: study/);
  assert.throws(() => render({ ...article, references: [article.references[0], article.references[0]] }), /duplicate article reference ID/);
  assert.throws(() => render({ ...article, status: 'published' }, false), /Invalid publication date|Invalid Insight/);
});

test('Insights groups illustrated cards by topic and exposes article section links and explainers', () => {
  const article = { ...layout, status: 'published', featured: 1, category: 'Law & Business', body: [
    { type: 'heading', text: 'Agreement' },
    { type: 'explainer', caption: 'What follows', ordered: true, items: [
      { label: 'Review', text: 'Read the agreement.' },
      { label: 'Check', text: 'Verify the details.' },
    ], note: 'Illustrative steps.' },
    { type: 'heading', text: 'Evidence' },
    { type: 'heading', text: 'Decision' },
  ] };
  const render = entry => createInsights({ name: author, insights: [entry] });
  const [index, page] = render(article);
  assert.match(index.body, /aria-label="Browse by topic"/);
  assert.match(index.body, /href="#topic-law-and-business"/);
  assert.match(index.body, /class="insights-opening"[\s\S]+class="insights-lead"/);
  assert.match(index.body, /class="insights-opening-art"[\s\S]+fetchpriority="high"/);
  assert.match(index.body, /class="insights-card-image" aria-hidden="true"/);
  assert.match(index.body, /id="topic-law-and-business"/);
  assert.match(page.body, /href="\/insights\/#topic-law-and-business"/);
  assert.match(page.body, /href="#insight-section-2">Evidence<\/a>/);
  assert.match(page.body, /id="insight-section-2">Evidence<\/h2>/);
  assert.match(page.body, /<figcaption>What follows<\/figcaption>/);
  assert.match(page.body, /<ol role="list"><li><strong>Review<\/strong>/);
  assert.throws(() => render({ ...article, featured: 0 }), /Invalid Insight/);
  assert.throws(() => render({ ...article, body: [{ type: 'explainer', caption: 'One item', items: [] }] }), /Explainers need/);
});
