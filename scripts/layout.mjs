import { action, escape, headerAssets, icon, image, motionAssets, pageIcons, safeLink, toggleIcon } from './components.mjs';
import { findNovel, renderNovelPage } from './novel.mjs';
import { commandAssets, commandPalette } from './commands.mjs';
import { clarityTag, googleAnalytics, simpleAnalyticsTag } from './analytics.mjs';
import { portfolioAssets, sectionLinkDialog } from './portfolio-features.mjs';
import { journeyAssets } from './journey.mjs';
import { privacyPath } from './privacy.mjs';
import { searchMetadata } from './seo.mjs';
import { isStudioPage } from '../public/studio-config.js';

function welcome(data) {
  const nameLines = data.name.trim().split(/\s+(?=\S+$)/);
  const portrait = data.aboutPortrait || data.portrait;
  return `<dialog class="opening" aria-labelledby="opening-name" aria-describedby="opening-caption">
    <div class="opening-sheet">
      <div class="opening-top">
        <p class="opening-label">Personal portfolio</p>
        <button class="opening-skip" type="button" autofocus>Skip intro ${icon('arrow-right')}</button>
      </div>
      <div class="opening-spread${portrait ? ' opening-with-portrait' : ''}">
        <div class="opening-copy">
          <p class="opening-name" id="opening-name">${nameLines.map(line => `<span><span>${escape(line)}</span></span>`).join(' ')}</p>
          <p class="opening-caption" id="opening-caption">A Level studies, experiences beyond the classroom, and fiction.</p>
        </div>
        ${portrait ? `<div class="opening-portrait" aria-hidden="true">${image(portrait, { sizes: '(max-width: 700px) 90vw, 480px' })}</div>` : ''}
      </div>
      <div class="opening-bottom">
        <p>Riyadh, Saudi Arabia</p>
        <div class="opening-track" aria-hidden="true"></div>
      </div>
    </div>
  </dialog>`;
}

export function renderPage({ data, page, navigation, origin, ready, preview, insightsStylesheet }) {
  if (page.layout === 'novel') return renderNovelPage({ data, page, origin, ready });
  if (page.redirect) {
    const destination = safeLink(page.redirect);
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(page.label)}</title><meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0;url=${destination}"></head>
<body><p><a href="${destination}">Continue to ${escape(page.label)}</a></p></body></html>`;
  }
  const missing = page.path === '/404/';
  const home = page.path === '/';
  const privacy = page.path === privacyPath;
  const about = page.path === '/about/';
  const journey = page.path === '/journey/';
  const contact = page.path === '/contact/';
  const insightsIndex = page.path === '/insights/';
  const studioCustom = isStudioPage(page.path);
  const portfolioFeatures = about || journey || /^(?:\/work\/|\/writing\/.+)/.test(page.path);
  const links = navigation.map(item => {
    const active = page.path === item.path || item.path !== '/' && page.path.startsWith(item.path);
    const isContact = item.path === '/contact/';
    const label = item.path === '/writing/' ? 'Writing' : item.label;
    const mark = pageIcons[item.path] ? icon(pageIcons[item.path]) : '';
    return `<a${isContact ? ' class="nav-contact"' : ''} href="${item.path}"${active ? ' aria-current="page"' : ''}><span class="top-menu-label">${mark}${escape(label)}</span></a>`;
  }).join('');
  const footerPages = navigation.filter(item => item.path !== '/' && item.path !== '/contact/');
  const footerContact = navigation.some(item => item.path === '/contact/');
  const footerNow = data.now ? `<a class="footer-link icon-label" href="/#now">${icon('clock')}Now</a>` : '';
  const google = googleAnalytics(data, origin, ready && !privacy);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="${insightsIndex ? '#34262b' : '#F2EDE3'}">
  ${searchMetadata({ data, page, origin, ready })}
  <link rel="icon" href="/favicon.svg?v=5" type="image/svg+xml">
  <link rel="preload" href="/fonts/dm-serif-text.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/source-sans-3.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/icons.css">
  <link rel="stylesheet" href="/styles.css?v=${home ? 'book-release-layout' : about ? 'about-hover' : 'experience-topics'}">${home && findNovel(data.writing)?.downloads?.length ? '\n  <link rel="stylesheet" href="/book-announcement.css">' : ''}
  ${studioCustom ? '<link rel="stylesheet" href="/studio-page.css?v=1">\n  <link rel="stylesheet" href="/studio-section.css?v=2">' : ''}
  ${!missing && !privacy ? '<script src="/studio-menu.js?v=1" type="module"></script>' : ''}
  ${privacy ? '<link rel="stylesheet" href="/privacy.css">' : ''}
  ${insightsStylesheet ? `<link rel="stylesheet" href="/${escape(insightsStylesheet)}">\n  ` : ''}<link rel="stylesheet" href="/navigation-motion.css?v=first-press">
  <script src="/navigation-motion.js" blocking="render"></script>
  ${portfolioFeatures ? portfolioAssets : ''}
  ${page.path === '/work/' && data.courses?.some(course => course.certificateUrl && course.certificatePreview) ? '<script src="/certificate-viewer.js" type="module"></script>' : ''}
  ${journey ? journeyAssets : ''}
  ${home ? '<link rel="stylesheet" href="/intro.css?v=quick-intro">\n  <script src="/intro.js?v=quick-intro" defer blocking="render"></script>' : ''}
  ${contact ? '<link rel="stylesheet" href="/contact.css?v=frame-budget">\n  <script src="/contact.js?v=draft" defer></script>\n  <script src="/contact-card.js" type="module"></script>' : ''}
  <link rel="stylesheet" href="/text-selection.css?v=frame-budget">
  <script src="/text-selection.js?v=frame-budget" defer></script>
  ${insightsIndex ? '<script src="/insights-search.js?v=share-link" type="module"></script>\n  ' : ''}${data.now ? commandAssets : ''}
  ${page.insight?.sources ? '<script src="/insights-citations.js" type="module"></script>\n  ' : ''}${page.insight && ready ? '<script src="/article-views.js" defer></script>' : ''}
  ${home && data.now ? '<script src="/now-editor.js?v=download-counts" defer></script>' : ''}
  <script src="/site.js?v=frame-budget" defer></script>
  ${headerAssets}
  ${motionAssets}
  ${clarityTag(data, origin, ready && !privacy)}
  ${google.head}
</head>
<body${contact ? ' class="contact-document"' : journey ? ' class="journey-document"' : insightsIndex ? ' class="insights-document"' : ''}>
  ${home ? welcome(data) : ''}
  <a class="skip" href="#main">Skip to content</a>
  ${preview ? '<aside class="preview-notice" aria-label="Development preview">' + (page.path.startsWith('/insights/') ? 'Private Insights preview' : 'Private design preview · Sample content for layout review') + '</aside>' : ''}
  <header class="site-header" data-blended-header${insightsIndex ? ' data-header-dark' : ''}>
    <div class="container header-inner">
      <a class="wordmark" href="/"><span>${escape(data.name)}</span></a>
      ${navigation.length > 1 ? `<button class="menu" aria-controls="navigation" aria-expanded="false" hidden>Menu${toggleIcon('list', 'x')}</button><div class="header-nav"><nav class="nav" id="navigation" aria-label="Primary">${links}</nav></div>` : ''}
    </div>
  </header>
  <main class="${home ? 'home-page' : about ? 'about-main' : journey ? 'journey-main' : insightsIndex ? 'insights-main' : 'container'}" id="main" tabindex="-1">${page.body}</main>
  <footer class="site-footer"><div class="container footer-inner">
    <div class="footer-identity">
      <a class="footer-name" href="/">${escape(data.name)}</a>
      <small>© <span data-year>${new Date().getFullYear()}</span></small>
      <a class="footer-link" href="${privacyPath}">Privacy Policy</a>
      ${google.notice}
    </div>
    ${footerPages.length || footerContact || footerNow ? `<nav class="footer-nav" aria-label="Footer">
      ${footerPages.map(item => `<a class="footer-link icon-label" href="${item.path}">${pageIcons[item.path] ? icon(pageIcons[item.path]) : ''}${item.path === '/writing/' ? 'Writing' : escape(item.label)}</a>`).join('')}
      ${footerNow}
      ${footerContact ? action('/contact/', 'Get in touch', 'button-link footer-contact', '', 'envelope-simple') : ''}
    </nav>` : ''}
  </div></footer>
  ${portfolioFeatures ? sectionLinkDialog : ''}
  ${data.now ? commandPalette : ''}
  ${missing || privacy ? '' : simpleAnalyticsTag(data, ready)}
</body>
</html>`;
}
