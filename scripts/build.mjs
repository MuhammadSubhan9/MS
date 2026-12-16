import { createHash } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile, copyFile, rm } from 'node:fs/promises';
import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { action, escape } from './components.mjs';
import { createPages } from './pages.mjs';
import { loadInsights } from './insights.mjs';
import { renderPage } from './layout.mjs';
import { privacyPage } from './privacy.mjs';
import { readStaticExternalRedirects } from './redirects.mjs';
import { documentTitle } from './seo.mjs';
import { studioPageShell } from './studio-markup.mjs';
import { businessCard, businessCardPath } from './business-card.mjs';
export { escape, createPages };

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const publicRoot = resolve(projectRoot, 'public');

async function publicFiles(dir = publicRoot, prefix = '') {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) throw new Error(`Unexpected hidden or linked public asset: ${name}`);
    if (entry.isDirectory()) {
      files.push(...await publicFiles(resolve(dir, entry.name), name + '/'));
      continue;
    }
    if (!entry.isFile() || !(/^(?:_headers|_redirects|_routes\.json)$/.test(name) ||
        /\.(?:avif|css|ico|jpe?g|js|pdf|png|svg|vcf|webp|woff2)$/i.test(name) || /(?:^|[-/])LICENSE\.txt$/i.test(name))) {
      throw new Error(`Unexpected public asset: ${name}`);
    }
    files.push(name);
  }
  return files;
}

async function verifyLocalFiles(pages, assets, defaultSocialImage) {
  const paths = new Set();
  const redirects = await readStaticExternalRedirects(resolve(publicRoot, '_redirects'));
  if (defaultSocialImage) paths.add(defaultSocialImage.src);
  const routes = new Set(pages.map(page => page.path));
  for (const page of pages) {
    if (page.socialImage) paths.add(page.socialImage.src);
    if (page.sitemapImage) paths.add(page.sitemapImage);
    for (const match of page.body.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      const path = match[1];
      if (redirects.has(path)) continue;
      if (path.endsWith('/')) {
        if (!routes.has(path)) throw new Error(`Missing internal page: ${path}`);
      } else {
        paths.add(path);
      }
    }
    for (const [, sources] of page.body.matchAll(/srcset="([^"]+)"/g)) {
      for (const source of sources.split(', ')) {
        const [path] = source.split(' ');
        if (path.startsWith('/')) paths.add(path);
      }
    }
  }
  for (const path of paths) {
    const name = decodeURIComponent(path.slice(1));
    const asset = resolve(publicRoot, name);
    if (!asset.startsWith(publicRoot + sep)) {
      throw new Error(`Asset outside its directory: ${path}`);
    }
    if (!assets.has(name)) throw new Error(`Missing public asset: ${path}`);
  }
}

export async function build({ preview = false, insightsPreview = false } = {}) {
  const data = JSON.parse(await readFile(new URL('../content/site.json', import.meta.url), 'utf8'));
  data.now = await readFile(new URL('../content/now.txt', import.meta.url), 'utf8');
  if (preview && !insightsPreview) {
    Object.assign(data, JSON.parse(await readFile(new URL('../tests/fixtures.json', import.meta.url), 'utf8')));
  } else {
    data.insights = await loadInsights({ preview: insightsPreview });
  }
  const privatePreview = preview || insightsPreview;
  const pages = [...createPages(data, { insightsPreview }), privacyPage];
  const assets = new Set(await publicFiles());
  const hasInsights = pages.some(page => page.path === '/insights/');
  const insightsCss = hasInsights ? (await readFile(resolve(publicRoot, 'insights.css'), 'utf8')).replace(/\r\n/g, '\n') : null;
  const insightsStylesheet = insightsCss === null ? '' : 'insights.' + createHash('sha256').update(insightsCss).digest('hex').slice(0, 12) + '.css';
  if (hasInsights) {
    const titles = new Set();
    const descriptions = new Set();
    for (const page of pages.filter(item => !item.redirect)) {
      const title = documentTitle(data, page).trim().toLowerCase();
      const description = page.description.trim().toLowerCase();
      if (titles.has(title) || descriptions.has(description)) {
        throw new Error(`Duplicate page title or description: ${page.path}`);
      }
      titles.add(title);
      descriptions.add(description);
    }
  } else {
    assets.delete('insights.css');
  }
  await verifyLocalFiles(pages, assets, data.seo.image);
  const navigation = ['/', '/about/', '/journey/', '/work/', '/insights/', '/writing/', '/contact/']
    .map(path => pages.find(page => page.path === path)).filter(Boolean);
  let origin = '';
  if (data.seo.origin) {
    const url = new URL(data.seo.origin);
    if (url.protocol !== 'https:' || url.origin !== data.seo.origin) throw new Error('Use a bare HTTPS public origin');
    origin = url.origin;
  }
  const ready = !privatePreview && Boolean(origin && data.introduction.length);
  const missing = {
    path: '/404/', label: 'Page not found', description: 'The requested page could not be found.',
    body: `<section class="error-page"><p class="eyebrow">404</p><h1>Page not found</h1><p class="lead">The address may have changed or the page may have been removed.</p>${action('/', 'Return home', 'button-link', '', 'house-line')}</section>`,
  };
  // Render and validate before replacing generated output.
  const rendered = [...pages, missing].map(page => ({
    path: page.path,
    indexable: !page.redirect && page !== missing,
    sitemapImage: page.sitemapImage,
    html: renderPage({ data, page, navigation, origin, ready, preview: privatePreview, insightsStylesheet }).replace(/^[\t ]+$/gm, ''),
  }));
  const indexNowKey = data.seo.indexNowKey;
  if (indexNowKey && !/^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey)) throw new Error('Invalid IndexNow key');
  const output = resolve(projectRoot, insightsPreview ? '.insights-preview' : preview ? '.preview' : 'dist');
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  for (const name of assets) {
    const target = resolve(output, name);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(resolve(publicRoot, name), target);
  }
  if (insightsStylesheet) await writeFile(resolve(output, insightsStylesheet), insightsCss);
  const studioOutput = output + studioPageShell.asset;
  await mkdir(studioOutput, { recursive: true });
  const studioTemplate = renderPage({
    data, page: { path: studioPageShell.path, label: studioPageShell.title,
      description: studioPageShell.description, body: studioPageShell.body },
    navigation, origin, ready, preview: false, insightsStylesheet,
  }).replace(/^[\t ]+$/gm, '');
  await writeFile(studioOutput + 'index.html', studioTemplate);
  if (origin && data.contact.email) {
    const card = businessCard(data, origin, ready);
    const cardOutput = output + businessCardPath;
    await mkdir(cardOutput, { recursive: true });
    await writeFile(cardOutput + 'index.html', card.html);
    await writeFile(cardOutput + 'contact.vcf', card.vcard);
  }
  for (const page of rendered) {
    const destination = page.path.endsWith('/') && page.path !== '/404/'
      ? `${output}${page.path}index.html` : `${output}${page.path.replace(/\/$/, '')}.html`;
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, page.html);
  }
  await writeFile(`${output}/robots.txt`, ready
    ? `User-agent: *\nAllow: /\nDisallow: /cdn-cgi/\nSitemap: ${origin}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n');
  if (ready) {
    const articles = pages.filter(page => page.insight).map(({ path, label }) => ({ path, title: label }));
    if (articles.length) await writeFile(`${output}/insight-view-index.json`, JSON.stringify({ origin, articles }) + '\n');
    const indexable = rendered.filter(page => page.indexable);
    const urls = indexable.map(({ path, sitemapImage }) => {
      const loc = `<loc>${escape(new URL(path, origin).href)}</loc>`;
      if (!sitemapImage) return `  <url>${loc}</url>`;
      const imageLoc = escape(new URL(sitemapImage, origin).href);
      return `  <url>\n    ${loc}\n    <image:image><image:loc>${imageLoc}</image:loc></image:image>\n  </url>`;
    }).join('\n');
    await writeFile(`${output}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`);
    if (indexNowKey) {
      const manifest = Object.fromEntries(indexable.map(({ path, html }) =>
        [new URL(path, origin).href, createHash('sha256').update(html).digest('hex')]));
      await writeFile(`${output}/indexnow-manifest.json`, JSON.stringify(manifest, null, 2) + '\n');
      await writeFile(`${output}/${indexNowKey}.txt`, indexNowKey);
    }
  }
  return { output, pages };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await build({
    preview: process.argv.includes('--preview'), insightsPreview: process.argv.includes('--preview-insights'),
  });
  console.log(`Built ${result.pages.length} pages in ${result.output}`);
}
