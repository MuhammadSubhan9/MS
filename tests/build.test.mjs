import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createPages, escape, build } from '../scripts/build.mjs';
import { createSiteServer } from '../scripts/server.mjs';
import { renderPage } from '../scripts/layout.mjs';
import { formatDate, image, safeLink } from '../scripts/components.mjs';
import { evidenceMap, portfolioRecords } from '../scripts/portfolio-features.mjs';
import { documentTitle } from '../scripts/seo.mjs';
const source = JSON.parse(await readFile(new URL('../content/site.json',import.meta.url)));
const fixtures = JSON.parse(await readFile(new URL('./fixtures.json',import.meta.url)));
const graph = markup => JSON.parse(markup.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];

test('unpopulated content produces only home', () => {
  const empty = {
    ...source,
    biography: [],
    interests: [],
    education: [],
    memberships: [],
    languages: [],
    courses: [],
    experience: [],
    achievements: [],
    projects: [],
    writing: [],
    contact: { links: [] },
  };
  const pages = createPages(empty);
  assert.deepEqual(pages.map(page => page.path), ['/']);
  const [, person] = graph(renderPage({ data: empty, page: pages[0], navigation: pages, origin: source.seo.origin, ready: true }));
  assert.equal(person.url, source.seo.origin + '/');
  assert.equal(person.mainEntityOfPage, undefined);
  assert.equal(person.memberOf, undefined);
});
test('populated content generates indexes and detail routes', () => {
  const pages = createPages({...source,...fixtures});
  assert.equal(pages.length, 9);
  assert.ok(pages.find(page => page.path === '/about/').body.includes('<details>'));
});
test('content is escaped and unsafe URLs fail the build', () => {
  assert.equal(escape('<script>'), '&lt;script&gt;');
  assert.throws(() => createPages({...source,contact:{email:'',links:[{label:'Bad',url:'javascript:alert(1)'}]}}), /Unsupported URL/);
});
test('duplicate detail slugs fail before publishing', () => {
  assert.throws(() => createPages({...source,projects:[fixtures.projects[0],fixtures.projects[0]]}), /duplicate/);
  const { slug, ...withoutSlug } = fixtures.projects[0];
  assert.throws(() => createPages({...source, projects:[withoutSlug]}), /slug/);
  assert.throws(() => safeLink('/section/..//other.example'), /Unsupported/);
});

test('the evidence map keeps same-named courses and experiences distinct', () => {
  const entry = { id: 'finance', title: 'Finance', evidence: { topics: ['business'] } };
  const records = portfolioRecords({ projects: [entry], courses: [entry], education: [], writing: [] });
  const markup = evidenceMap(records);
  for (const key of ['work:finance', 'course:finance']) {
    assert.ok(markup.includes(`data-evidence-node="${key}"`));
    assert.ok(markup.includes(`data-evidence-record="${key}"`));
  }
});
test('public build excludes fixture data and includes production SEO', async () => {
  const { output, pages } = await build();
  const html = await readFile(`${output}/index.html`, 'utf8');
  assert.ok(html.includes('href="/about/"'));
  assert.ok(html.includes('href="/work/"'));
  assert.ok(html.includes('href="/journey/"'));
  assert.match(html, /<footer[\s\S]*href="\/privacy">Privacy Policy<\/a>/);
  const privacy = await readFile(`${output}/privacy.html`, 'utf8');
  assert.match(privacy, /rel="canonical" href="https:\/\/msubhan\.me\/privacy"/);
  assert.match(privacy, /<h2 id="research-data">MS Research Intelligence<\/h2>/);
  assert.match(privacy, /Tavily receives search queries\. Zyte Scrapy Cloud receives the selected public URLs/);
  assert.match(privacy, /href="mailto:contact@msubhan\.me"/);
  assert.doesNotMatch(privacy, /data-clarity-project|data-ga4-id|src="\/simple-analytics\.js"/);
  assert.match(html, /class="footer-link icon-label" href="\/#now">[^\n]+>Now<\/a>/);
  const legacyNow = await readFile(`${output}/now/index.html`, 'utf8');
  assert.match(legacyNow, /http-equiv="refresh" content="0;url=\/#now"/);
  const sourceNow = await readFile(new URL('../content/now.txt', import.meta.url), 'utf8');
  const [nowDate] = sourceNow.trim().split(/\r?\n/, 1);
  assert.ok(html.includes(`<time datetime="${nowDate}">${formatDate(nowDate)}</time>`));
  assert.match(html, /class="reading now-copy"><p>\S/);
  assert.doesNotMatch(html, /class="command-result"/);
  assert.match(html, /id="now-editor-code" type="password"/);
  assert.match(html, /class="command-unlock" type="button">Unlock Ctrl\+K/);
  assert.ok(!html.includes('Private design preview'));
  const contact = await readFile(`${output}/contact/index.html`, 'utf8');
  assert.ok(contact.includes('href="mailto:contact@msubhan.me"'));
  assert.ok(contact.includes(`href="${source.contact.vcard}" download`));
  const linkedIn = source.contact.links.find(link => link.label === 'LinkedIn').url;
  assert.ok(contact.includes('href="' + linkedIn + '"'));
  const vcard = await readFile(output + source.contact.vcard, 'utf8');
  assert.ok(vcard.includes('URL:' + linkedIn + '\r\n'));
  assert.ok(vcard.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n'));
  assert.ok(vcard.includes(`FN:${source.name}\r\n`));
  assert.ok(vcard.includes(`EMAIL;TYPE=INTERNET:${source.contact.email}\r\n`));
  assert.ok(vcard.includes(`URL:${source.seo.origin}/\r\n`));
  const novel = await readFile(`${output}/writing/index.html`, 'utf8');
  assert.match(html, /class="home-book-release" href="\/writing\/#download"/);
  assert.match(html, /<dialog class="home-book-announcement" data-book-announcement/);
  assert.match(html, /href="\/book-announcement\.css"/);
  assert.match(html, /src="\/book-announcement\.js\?v=conservatory" defer/);
  assert.match(novel, /src="\/novel-downloads\.js" defer/);
  assert.match(novel, /data-novel-download="pdf"/);
  assert.match(novel, /data-novel-download="epub"/);
  assert.ok(html.includes(`<cite>${escape(source.writing[0].title)}</cite>`));
  const journey = await readFile(`${output}/journey/index.html`, 'utf8');
  assert.match(journey, /id="milestone-igcses"/);
  assert.ok(journey.includes('<a href="/insights/the-anatomy-of-a-corporate-acquisition/">corporate transactions</a>'));
  assert.match(journey, /href="\/about\/#igcses"/);
  assert.ok(journey.indexOf('id="milestone-course-crew-management"') < journey.indexOf('id="milestone-unesco-ai-forum"'));
  assert.doesNotMatch(journey, /Older milestone|Newer milestone/);
  assert.match(journey, /class="journey-present-link" href="#in-progress"/);
  assert.match(journey, /href="#journey-year-2024" data-journey-chapter-link/);
  assert.match(journey, /id="journey-year-2026" tabindex="-1"/);
  assert.equal(journey.match(/data-journey-entry data-share-section/g).length, source.journey.milestones.length);
  assert.equal(journey.match(/class="journey-visual" data-journey-visual>\s*<figure>/g).length, source.journey.milestones.length);
  assert.match(journey, /src="\/images\/journey\/aircraft-design\.webp"/);
  await assert.rejects(readFile(`${output}/work/layout-study/index.html`), { code: 'ENOENT' });
  const work = await readFile(`${output}/work/index.html`, 'utf8');
  assert.match(work, /forum-delegates-800\.webp 800w, \/images\/forum-delegates\.jpg 1600w/);
  assert.match(work, /<span class="experience-index-topic">Aviation<\/span><span>December 2025<\/span>/);
  assert.doesNotMatch(work + journey, /ChatGPT|Putting my portfolio together/);
  const about = await readFile(`${output}/about/index.html`, 'utf8');
  assert.match(html, /href="\/work\/leap-riyadh\/"><span class="link-label">Read my LEAP report<\/span>/);
  assert.ok(about.includes(`href="${source.contact.cv}" download>Download profile (PDF)`));
  assert.ok(!contact.includes(source.contact.cv));
  assert.ok(about.includes('<a href="/insights/what-writing-fiction-has-taught-me-about-human-behaviour/">memory and the stories people tell about the past</a>'));
  assert.doesNotMatch(about, /Web development/);
  const iconSprite = await readFile(`${output}/icons/phosphor-regular.svg`, 'utf8');
  const symbols = new Set(Array.from(iconSprite.matchAll(/<symbol id="([^"]+)"/g), match => match[1]));
  for (const [name, page] of Object.entries({ home: html, about, work, journey, writing: novel, contact })) {
    const references = [...page.matchAll(/<use href="\/icons\/phosphor-regular\.svg#([^"]+)"/g)];
    assert.ok(references.length > 0, `${name} includes site icons`);
    for (const [, symbol] of references) assert.ok(symbols.has(symbol), `${name} icon ${symbol} exists`);
  }
  for (const page of [html, contact, novel]) {
    assert.equal(page.split(`data-clarity-project="${source.analytics.clarityProject}"`).length, 2);
    assert.equal(page.split(`data-ga4-id="${source.analytics.googleMeasurementId}"`).length, 2);
    assert.ok(page.includes(`data-analytics-origin="${source.seo.origin}"`));
    assert.ok(page.includes('Website analytics'));
    assert.ok(!page.includes('data-ga4-choice'));
  }
  assert.match(contact, /<form class="contact-form"[^>]*data-clarity-mask="true"/);
  const nativeContactAction = source.contact.formEndpoint.replace('/ajax/', '/');
  assert.ok(contact.includes(`action="${nativeContactAction}" method="post"`));
  assert.ok(contact.includes(`data-form-submit-url="${source.contact.formEndpoint}"`));
  assert.ok(new URL(source.contact.formEndpoint).pathname.endsWith('/' + source.contact.email));
  assert.match(contact, /name="_honey"/);
  const contactOrigin = new URL(source.contact.formEndpoint).origin;
  const contactHeaders = await readFile(`${output}/_headers`, 'utf8');
  for (const directive of ['connect-src', 'form-action']) {
    const sources = contactHeaders.split(/[;\r\n]/).map(part => part.trim())
      .find(part => part.startsWith(directive + ' '))?.split(' ');
    assert.ok(sources?.includes(contactOrigin), directive + ' permits form delivery');
  }
  assert.match(novel, /<h1[^>]*><span>The Eleventh<\/span> <em>Rehearsal<\/em><\/h1>/);
  assert.match(novel, /id="synopsis"/);
  assert.match(novel, /The woman on the screen said she had never been afraid of her husband/);
  assert.match(novel, /<h3>Part One<\/h3>/);
  assert.match(novel, /tore up Robert Ashcombe’s proposed statement and dropped the pieces into a public bin/);
  assert.match(novel, /Eleven of what\?/);
  assert.match(novel, /I don’t want to guess/);
  assert.doesNotMatch(novel, /Room Tone|Then somebody knows/);
  assert.match(novel, /id="download"/);
  assert.match(novel, /id="release-updates"/);
  for (const { format, url } of source.writing[0].downloads) {
    assert.ok(novel.includes(`href="${url}"`), format + ' download is linked');
    assert.ok(novel.includes(`Download ${format}`), format + ' download is labelled');
  }
  assert.doesNotMatch(novel, /novel-subscription\.js|in progress|Release updates/i);
  const legacyNovel = await readFile(`${output}/writing/the-eleventh-rehearsal/index.html`, 'utf8');
  assert.match(legacyNovel, /http-equiv="refresh" content="0;url=\/writing\/"/);
  await assert.rejects(readFile(`${output}/writing/sample-article/index.html`), { code: 'ENOENT' });
  assert.ok(html.includes(`<title>${source.seo.title}</title>`));
  assert.ok(html.includes(`property="og:title" content="${source.seo.homeSocial.title}"`));
  assert.ok(html.includes(`property="og:description" content="${source.seo.homeSocial.description}"`));
  assert.ok(html.includes(`property="og:image" content="${source.seo.origin}${source.seo.image.src}"`));
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  const productionOrigin = 'https://msubhan.me';
  const portrait = source.aboutPortrait || source.portrait;
  const sitemap = await readFile(`${output}/sitemap.xml`, 'utf8');
  const indexable = pages.filter(page => !page.redirect);
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url),
    indexable.map(page => productionOrigin + page.path));
  assert.match(sitemap, /xmlns:image="http:\/\/www\.google\.com\/schemas\/sitemap-image\/1\.1"/);
  assert.deepEqual([...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<image:image><image:loc>([^<]+)<\/image:loc><\/image:image>/g)]
    .map(([, page, image]) => [page, image]), [
    [productionOrigin + '/', productionOrigin + source.portrait.src],
    [productionOrigin + '/about/', productionOrigin + portrait.src],
  ]);
  assert.equal(await readFile(`${output}/robots.txt`, 'utf8'),
    'User-agent: *\nAllow: /\nDisallow: /cdn-cgi/\nSitemap: https://msubhan.me/sitemap.xml\n');
  const indexNow = JSON.parse(await readFile(`${output}/indexnow-manifest.json`, 'utf8'));
  assert.deepEqual(Object.keys(indexNow), indexable.map(page => productionOrigin + page.path));
  assert.equal(await readFile(`${output}/${source.seo.indexNowKey}.txt`, 'utf8'), source.seo.indexNowKey);
  const titles = new Set();
  const descriptions = new Set();
  const insightLinks = new Set();
  const websiteId = productionOrigin + '/#website';
  const personId = productionOrigin + '/#person';
  const authorUrl = productionOrigin + '/about/';
  const profileId = authorUrl + '#profile';
  for (const page of indexable) {
    const file = page.path.endsWith('/') ? page.path + 'index.html' : page.path + '.html';
    const markup = await readFile(output + file, 'utf8');
    for (const [tag] of markup.matchAll(/<img\b[^>]*>/g)) {
      assert.match(tag, /\s+alt="(?:[^"\s][^"]*)?"/, `${page.path} ${tag}`);
      if (tag.includes('src="/images/event-')) assert.match(tag, /\s+alt=""/, page.path);
    }
    const canonical = productionOrigin + page.path;
    assert.equal(indexNow[canonical], createHash('sha256').update(markup).digest('hex'));
    assert.ok(markup.includes(`rel="canonical" href="${canonical}"`), page.path);
    assert.ok(markup.includes(`property="og:url" content="${canonical}"`), page.path);
    assert.match(markup, /name="robots" content="index,follow,max-image-preview:large"/);
    assert.doesNotMatch(markup, /muhammadsubhan\.pages\.dev/i);
    assert.doesNotMatch(markup, /github\.com\/muhammadsubhan9\b/i);
    const title = markup.match(/<title>([^<]+)<\/title>/)[1];
    const description = markup.match(/name="description" content="([^"]+)"/)[1];
    const imageUrl = new URL(markup.match(/property="og:image" content="([^"]+)"/)[1]);
    assert.equal(imageUrl.origin, productionOrigin);
    await readFile(output + imageUrl.pathname);
    assert.ok(markup.includes(`name="twitter:image" content="${imageUrl.href}"`));
    assert.match(markup, /property="og:image:alt" content="[^"]+"/);
    assert.equal([...markup.matchAll(/<h1\b/g)].length, 1, page.path);
    if (page.insight) {
      assert.ok(documentTitle(source, page).length <= 70, page.path);
      assert.ok(markup.includes(`<h1>${escape(page.insight.title)}</h1>`), page.path);
      const [article] = graph(markup);
      assert.equal(article.headline, page.insight.title);
      assert.deepEqual(article.author, {
        '@type': 'Person', '@id': personId, name: source.name, url: authorUrl,
      }, page.path);
      assert.deepEqual(article.isPartOf, { '@id': websiteId }, page.path);
      assert.ok(markup.includes(`<a href="/about/" rel="author">${escape(source.name)}</a>`), page.path);
    }
    if (page.path !== '/insights/') {
      for (const [, target] of markup.matchAll(/<a\b[^>]*\bhref="(\/insights\/(?:[a-z0-9-]+\/)+)(?:[#"])/g)) {
        if (target !== page.path) insightLinks.add(target);
      }
    }
    titles.add(title);
    descriptions.add(description);
  }
  assert.equal(titles.size, indexable.length);
  assert.equal(descriptions.size, indexable.length);
  for (const page of indexable.filter(page => page.insight)) {
    assert.ok(insightLinks.has(page.path), `Missing an inbound link beyond the Insights archive: ${page.path}`);
  }

  const [website, homePerson] = graph(html);
  const [profile, aboutPerson] = graph(about);
  assert.equal(website['@type'], 'WebSite');
  assert.equal(website['@id'], websiteId);
  assert.equal(website.name, source.name);
  assert.equal(website.url, productionOrigin + '/');
  assert.deepEqual(website.about, { '@id': personId });
  assert.deepEqual(website.publisher, website.about);
  assert.match(html, /id="person" aria-labelledby="home-title"/);
  assert.equal(profile['@type'], 'ProfilePage');
  assert.equal(profile['@id'], profileId);
  assert.equal(profile.url, authorUrl);
  assert.deepEqual(profile.isPartOf, { '@id': websiteId });
  assert.deepEqual(profile.mainEntity, { '@id': personId });
  assert.equal(aboutPerson['@id'], personId);
  assert.equal(aboutPerson.name, source.name);
  assert.equal(aboutPerson.url, authorUrl);
  assert.deepEqual(aboutPerson.mainEntityOfPage, { '@id': profileId });
  assert.deepEqual(aboutPerson.sameAs, ['https://www.linkedin.com/in/muhammadsubhan9']);
  assert.deepEqual(aboutPerson.memberOf, source.memberships.map(({ name, abbreviation, website }) => ({
    '@type': 'Organization', name, ...(abbreviation && { alternateName: abbreviation }), url: website,
  })));
  assert.match(about, /<h2 id="memberships-title">Memberships &amp; Affiliations<\/h2>/);
  assert.doesNotMatch(html, /id="memberships"|href="#memberships"/);
  assert.doesNotMatch(about, /href="#memberships"/);
  const membershipSection = about.match(/<section[^>]+id="memberships"[^>]*>([\s\S]+?)<\/section>/)[1];
  assert.equal([...membershipSection.matchAll(/class="membership-card"/g)].length, source.memberships.length);
  for (const { grade, chapter, since, website, description, logo } of source.memberships) {
    assert.ok(membershipSection.includes(escape(grade)));
    if (chapter) assert.ok(membershipSection.includes(escape(chapter)));
    if (description) assert.ok(membershipSection.includes(escape(description)));
    assert.ok(membershipSection.includes(`<time datetime="${since}">`));
    assert.ok(membershipSection.includes(`href="${website}"`));
    if (logo) {
      assert.ok(membershipSection.includes(`src="${logo.src}" alt=""`));
      const file = await readFile(output + logo.src);
      assert.equal(file.toString('ascii', 8, 12), 'WEBP', logo.src);
    }
  }
  assert.deepEqual(homePerson, aboutPerson);
  assert.deepEqual(aboutPerson.image, {
    '@type': 'ImageObject',
    contentUrl: productionOrigin + portrait.src,
    caption: portrait.alt,
    width: { '@type': 'QuantitativeValue', value: portrait.width, unitText: 'px' },
    height: { '@type': 'QuantitativeValue', value: portrait.height, unitText: 'px' },
  });
  const primaryPortrait = `<img src="${portrait.src}" alt="${escape(portrait.alt)}"`;
  assert.ok(about.includes(primaryPortrait));
  assert.ok(html.includes(primaryPortrait));
  const portraitSrcset = portrait.sources.map(({ src, width }) => `${src} ${width}w`).join(', ');
  assert.ok(about.includes(`srcset="${portraitSrcset}"`));
  for (const { src } of portrait.sources) {
    const file = await readFile(output + src);
    assert.equal(file.toString('ascii', 8, 12), 'WEBP', src);
  }
  assert.match(novel, /href="\/about\/" rel="author">Muhammad Subhan<\/a>/);
  for (const url of aboutPerson.sameAs) assert.ok(about.includes(`href="${url}" rel="me"`));
  const redirects = (await readFile(`${output}/_redirects`, 'utf8')).replaceAll('\r\n', '\n');
  const rules = redirects.split('\n').filter(line => line.trim() && !line.startsWith('#')).map(line => line.split(/\s+/));
  const sources = new Set(rules.map(([from]) => from));
  assert.equal(sources.size, rules.length);
  for (const [from, to, status] of rules) {
    assert.match(from, /^\/[^*?#]+$/);
    const target = new URL(to, productionOrigin);
    const bookDownload = source.writing[0].downloads.find(download => download.url === from);
    if (bookDownload) {
      assert.equal(status, '302');
      assert.equal(target.origin, 'https://github.com');
      assert.match(target.pathname, /\/releases\/download\//);
      assert.ok(target.pathname.endsWith(`/The-Eleventh-Rehearsal.${bookDownload.format.toLowerCase()}`));
      continue;
    }
    assert.equal(status, '301');
    assert.equal(target.origin, productionOrigin, from);
    assert.ok(!sources.has(target.pathname), `${from} redirects through ${target.pathname}`);
    const file = target.pathname.endsWith('/') ? target.pathname + 'index.html' : target.pathname;
    const body = await readFile(output + file);
    if (target.hash) assert.ok(body.includes(`id="${target.hash.slice(1)}"`), `${to} fragment exists`);
  }
  const destinations = new Map(rules);
  assert.equal(destinations.get('/images/about-portrait.jpg'), portrait.src);
  await assert.rejects(readFile(output + '/images/about-portrait.jpg'), { code: 'ENOENT' });
  assert.equal(destinations.get('/about.html'), '/about/');
  assert.equal(destinations.get('/languages/established'), '/about/#languages-spoken');
  assert.equal(destinations.get('/languages/exploring'), '/about/#languages-learning');
  assert.equal(destinations.get('/languages/working'), '/about/#language-arabic');
  assert.equal(destinations.get('/writing/the-eleventh-rehearsal/'), '/writing/');
  for (const path of ['/projects', '/learning/resilience', '/events/real-estate', '/journal/archive', '/work/layout-study']) {
    assert.ok(!sources.has(path) && !sources.has(path + '.html') && !sources.has(path + '/'));
  }
  assert.ok((await readFile(`${output}/404.html`, 'utf8')).includes('Return home'));
});

test('article dates and required image metadata are validated', () => {
  assert.equal(formatDate('2026-11-15'), '15 November 2026');
  assert.throws(() => formatDate('2026-02-30'), /Invalid publication/);
  assert.throws(() => image({src:'/portrait.webp'}), /alt text/);
  const asset = { src: '/portrait.webp', width: 10, height: 10, alt: 'A portrait' };
  assert.match(image(asset, { decorative: true }), /\balt=""/);
  assert.match(image(asset), /\balt="A portrait"/);
  assert.throws(() => image({ ...asset, width: 0 }, { decorative: true }), /dimensions/);
});

test('nested pages mark their parent navigation and 404 omits canonical', () => {
  const data = {...source,...fixtures};
  const pages = createPages(data);
  const page = pages.find(page => page.path === '/work/layout-study/');
  const navigation = pages.filter(page => ['/','/work/'].includes(page.path));
  const html = renderPage({data,page,navigation,origin:'https://example.com',ready:true,preview:false});
  assert.ok(html.includes('href="/work/" aria-current="page"'));
  assert.ok(html.includes('https://example.com/work/layout-study/'));
  const missing = renderPage({data,page:{...page,path:'/404/'},navigation,origin:'https://example.com',ready:true,preview:false});
  assert.ok(!missing.includes('rel="canonical"'));
  assert.ok(missing.includes('noindex,nofollow'));
});

test('preview routes, local links, redirects and HTTP errors work', async () => {
  const {output,pages} = await build({preview:true});
  const server = createSiteServer(output);
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const page of pages) {
      const response = await fetch(origin + page.path);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(!html.includes('data-clarity-project'), 'Preview builds should not load Clarity');
      assert.ok(!html.includes('data-ga4-id'), 'Preview builds should not load Google Analytics');
      for (const [,href] of html.matchAll(/(?:href|src)="(\/[^"#]*)/g)) {
        assert.equal((await fetch(origin + href)).status, 200, href);
      }
    }
    assert.equal((await fetch(origin+'/about',{redirect:'manual'})).status,308);
    const queryRedirect = await fetch(origin+'/about?from=work', {redirect:'manual'});
    assert.equal(queryRedirect.headers.get('Location'), '/about/?from=work');
    const uncompressed = await fetch(origin+'/', {headers:{'Accept-Encoding':'gzip;q=0'}});
    assert.equal(uncompressed.headers.get('Content-Encoding'), null);
    assert.equal((await fetch(origin+'/missing')).status,404);
    assert.equal((await fetch(origin+'/%zz')).status,400);
    assert.equal((await fetch(origin+'/',{method:'POST'})).status,405);
    assert.equal(await (await fetch(origin+'/',{method:'HEAD'})).text(),'');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
