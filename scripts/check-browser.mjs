import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { browser, waitFor } from './browser-client.mjs';
import { createSiteServer } from './server.mjs';

const server = createSiteServer(resolve('dist')).listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let chrome;
try {
  chrome = await browser();
  const errors = [];
  chrome.listeners.push(event => {
    if (event.method === 'Runtime.exceptionThrown') errors.push(event.params.exceptionDetails.text);
  });
  await chrome.call('Runtime.enable');
  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  for (const width of [320, 701, 1440]) {
    await chrome.navigate(origin + '/', width);
    assert.equal(await chrome.evaluate(`(() => {
      const masthead = document.querySelector('.home-opening');
      const intro = document.querySelector('.home-intro-band');
      return intro.getBoundingClientRect().top >= masthead.getBoundingClientRect().bottom &&
        [...masthead.querySelectorAll('.name-line > span')].every(line => {
          const text = document.createRange();
          text.selectNodeContents(line);
          return text.getClientRects().length === 1 && text.getBoundingClientRect().right <= line.getBoundingClientRect().right + 1;
        });
    })()`), true, `the name fits without wrapping and the introduction sits below it at ${width}px`);

    await chrome.navigate(origin + '/about/', width);
    assert.equal(await chrome.evaluate(`(() => {
      const bounds = selector => document.querySelector(selector).getBoundingClientRect();
      return bounds('.about-hero').bottom < bounds('.about-continuation').top &&
        bounds('#education').top < bounds('.about-opening').bottom;
    })()`), true, `education overlaps the fade and clears the biography at ${width}px`);
  }

  const selection = await chrome.evaluate(`(() => {
    const paragraph = document.querySelector('.about-biography p:last-child');
    const text = paragraph.firstChild;
    const range = new Range();
    range.setStart(text, 0);
    range.setEnd(text, Math.min(110, text.length));
    window.getSelection().addRange(range);
    const dark = getComputedStyle(paragraph, '::selection');
    const light = getComputedStyle(document.querySelector('#education h2'), '::selection');
    return {
      dark: [dark.color, dark.backgroundColor],
      light: [light.color, light.backgroundColor],
      text: range.toString(),
    };
  })()`);
  assert.equal(selection.dark[0], 'rgb(45, 27, 21)');
  assert.match(selection.dark[1], /^rgba\(237, 207, 165, /);
  assert.equal(selection.light[0], 'rgb(255, 246, 232)');
  assert.match(selection.light[1], /^rgba\(90, 48, 63, /);
  await waitFor(() => chrome.evaluate("document.querySelector('.selection-ribbon')?.hidden === false"), 'selection ribbon');
  assert.equal(await chrome.evaluate("getComputedStyle(document.querySelector('.selection-ribbon')).pointerEvents"), 'none');
  assert.equal(await chrome.evaluate(`(() => {
    const strip = document.querySelector('.selection-ribbon-strip');
    return strip.getBoundingClientRect().width > 0 && getComputedStyle(strip).backgroundImage.includes('linear-gradient');
  })()`), true);
  assert.equal(await chrome.evaluate('window.getSelection().toString()'), selection.text);
  await chrome.evaluate('window.getSelection().removeAllRanges()');
  await waitFor(() => chrome.evaluate("document.querySelector('.selection-ribbon').hidden"), 'clearing the selection ribbon');
  const points = await chrome.evaluate(`(() => {
    const paragraph = document.querySelector('.about-biography p:last-child');
    paragraph.scrollIntoView({ block: 'center', behavior: 'instant' });
    const text = paragraph.firstChild;
    return [3, 42, 114].map(offset => {
      const range = new Range();
      range.setStart(text, offset);
      range.setEnd(text, offset + 1);
      const box = range.getBoundingClientRect();
      return { x: Math.round(box.right), y: Math.round(box.top + box.height / 2) };
    });
  })()`);
  await chrome.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...points[0], button: 'left', buttons: 1, clickCount: 1 });
  for (const point of points.slice(1)) {
    await chrome.call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point, button: 'left', buttons: 1 });
    await waitFor(() => chrome.evaluate(`(() => {
      const edge = document.querySelector('.selection-ribbon[data-dragging] .selection-ribbon-opening');
      if (!edge || !edge.style.clipPath.includes(' Q ') || !window.getSelection().toString()) return false;
      const box = edge.firstElementChild.getBoundingClientRect();
      return Math.abs(box.left + box.width / 2 - ${point.x}) < 2;
    })()`), 'glass edge tracks the held pointer');
  }
  const draggedText = await chrome.evaluate('window.getSelection().toString()');
  await chrome.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...points.at(-1), button: 'left', buttons: 0, clickCount: 1 });
  await waitFor(() => chrome.evaluate("!document.querySelector('.selection-ribbon').hasAttribute('data-dragging')"), 'glass edge settles on release');
  assert.equal(await chrome.evaluate("document.querySelector('.selection-ribbon').hidden"), false);
  assert.equal(await chrome.evaluate('window.getSelection().toString()'), draggedText);

  for (const width of [360, 1440]) {
    await chrome.navigate(origin + '/insights/', width);
    await waitFor(() => chrome.evaluate('!document.querySelector(".insights-search").hidden'), 'Insights search to load');
    const search = query => chrome.evaluate(`(() => {
      const input = document.querySelector('#insights-query');
      input.value = ${JSON.stringify(query)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return [...document.querySelectorAll('[data-insight-search-group]:not([hidden]) [data-insight-search-item]:not([hidden]) :is(h3,h4) a')]
        .map(link => link.getAttribute('href'));
    })()`);
    const results = await search('Law Business');
    for (const path of [
      '/insights/guides/how-company-acquisitions-work/',
      '/insights/reference/what-does-a-buyer-pay-in-an-acquisition/',
      '/insights/comparisons/share-purchase-vs-asset-purchase/',
      '/insights/the-anatomy-of-a-corporate-acquisition/',
    ]) assert.ok(results.includes(path), `${path} is searchable at ${width}px`);
    assert.deepEqual(await search('zzzz nonmatching reference query'), []);
    assert.match(await chrome.evaluate('document.querySelector(".insights-search-status").textContent'), /No results/);
    assert.equal(await chrome.evaluate('document.querySelector("#insights-archive").hidden'), true);
    await chrome.evaluate('document.querySelector(".insights-search-clear").click()');
    assert.equal(await chrome.evaluate('document.activeElement.id'), 'insights-query');
    assert.equal(await chrome.evaluate('document.querySelector("#insights-library-results").hidden'), true);
    assert.equal(await chrome.evaluate('document.querySelector(".insights-features").hidden'), false);
    await chrome.evaluate('document.activeElement.blur(); scrollTo(0, 0)');
    assert.equal(await chrome.evaluate(`(() => {
      const hero = document.querySelector('.insights-opening-art img');
      const story = document.querySelector('.insights-lead a');
      return hero.naturalWidth > 0 && hero.getBoundingClientRect().top < innerHeight / 2 &&
        story.getBoundingClientRect().top < innerHeight && document.documentElement.scrollWidth <= innerWidth;
    })()`), true, 'featured story and artwork are visible in the first viewport');

    await search('Law Business');
    const lookup = '[data-insight-search-item]:not([hidden]) a[href="/insights/the-anatomy-of-a-corporate-acquisition/"]';
    const scroll = await chrome.evaluate(`(() => {
      const result = document.querySelector(${JSON.stringify(lookup)});
      result.scrollIntoView({ block: 'center', behavior: 'instant' });
      return scrollY;
    })()`);
    assert.ok(scroll > 50, 'the search result is below the top of the page');
    const history = await chrome.call('Page.getNavigationHistory');
    await chrome.evaluate('document.querySelector(' + JSON.stringify(lookup) + ').click()');
    await waitFor(() => chrome.evaluate("location.pathname === '/insights/the-anatomy-of-a-corporate-acquisition/'"), 'opening an Insights result');
    await chrome.call('Page.navigateToHistoryEntry', { entryId: history.entries[history.currentIndex].id });
    const restoredSearch = () => chrome.evaluate(`
      location.pathname === '/insights/' &&
      document.querySelector('#insights-query')?.value === 'Law Business' &&
      !!document.querySelector(${JSON.stringify(lookup)}) &&
      document.querySelector('.insights-features').hidden &&
      Math.abs(scrollY - ${scroll}) < 3
    `).catch(() => false);
    await waitFor(restoredSearch, 'Back restores the Insights results and scroll position');
    await chrome.call('Page.reload', { ignoreCache: true });
    await waitFor(restoredSearch, 'a rebuilt Insights page restores the same history entry');

    const sharedQuery = 'Law & Business';
    const expectedResults = await search(sharedQuery);
    await waitFor(() => chrome.evaluate("new URL(location.href).searchParams.get('q') === 'Law & Business'"),
      'the address bar reflects the active query');
    await chrome.evaluate(`
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: async text => { window.copiedSearch = text; } },
      });
      document.querySelector('.insights-search-share').click();
    `);
    const sharedUrl = await waitFor(() => chrome.evaluate('window.copiedSearch'), 'copying the Insights search');
    assert.equal(new URL(sharedUrl).searchParams.get('q'), sharedQuery);
    await chrome.navigate(origin + '/contact/', width);
    await chrome.navigate(sharedUrl, width);
    await waitFor(() => chrome.evaluate(`
      document.querySelector('#insights-query')?.value === 'Law & Business' &&
      document.querySelector('.insights-search').getBoundingClientRect().top < innerHeight / 2
    `), 'a shared search opens at the search controls');
    const sharedResults = await chrome.evaluate(`
      [...document.querySelectorAll('[data-insight-search-group]:not([hidden]) [data-insight-search-item]:not([hidden]) :is(h3,h4) a')]
        .map(link => link.getAttribute('href'))
    `);
    assert.deepEqual(sharedResults, expectedResults);
    await chrome.evaluate("document.querySelector('.insights-search-clear').click()");
    assert.ok(await chrome.evaluate("!new URL(location.href).searchParams.has('q') && document.querySelector('.insights-search-share').hidden"));

    await chrome.navigate(origin + '/insights/should-corporate-lawyers-understand-technology/', width);
    const sourcePosition = await chrome.evaluate(`(() => {
      const citation = document.querySelector('.insights-citation a');
      citation.scrollIntoView({ block: 'center', behavior: 'instant' });
      citation.focus({ preventScroll: true });
      return scrollY;
    })()`);
    await chrome.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\\r' });
    await chrome.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    assert.ok(await chrome.evaluate(`(() => {
      const citation = document.querySelector('.insights-citation a');
      const reference = document.getElementById(citation.hash.slice(1));
      const preview = document.querySelector('#insights-source-preview');
      const link = preview.querySelector('.insights-preview-link');
      const box = preview.getBoundingClientRect();
      return preview.matches(':popover-open') && scrollY === ${sourcePosition} && !location.hash &&
        preview.querySelector('#insights-preview-title').textContent === reference.querySelector('.insights-reference-title').textContent &&
        link.href === reference.querySelector('.insights-reference-title').href && link.target === '_blank' &&
        preview.querySelector('.insights-preview-meta').textContent.includes(reference.querySelector('.insights-reference-publisher').textContent) &&
        preview.querySelector('.insights-preview-meta').textContent.includes(reference.querySelector('.insights-reference-date').textContent) &&
        box.width > 0 && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
    })()`), 'opening a citation shows its source against the same reading position');
    await chrome.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await waitFor(() => chrome.evaluate(`
      !document.querySelector('#insights-source-preview').matches(':popover-open') &&
      document.activeElement === document.querySelector('.insights-citation a') && scrollY === ${sourcePosition}
    `), 'Escape returns focus to the citation at the same position');

    await chrome.navigate(origin + '/insights/reference/what-does-a-buyer-pay-in-an-acquisition/', width);
    const { x, y, noteX, noteY, right, bottom, scrollWidth, source } = await chrome.evaluate(`(() => {
      const paragraph = document.querySelector('.insights-annotated > p').getBoundingClientRect();
      const note = document.querySelector('.insights-definition').getBoundingClientRect();
      return { x: paragraph.x, y: paragraph.y, noteX: note.x, noteY: note.y, right: paragraph.right,
        bottom: paragraph.bottom, scrollWidth: document.documentElement.scrollWidth,
        source: document.querySelector('.insights-answer .insights-source-link').href };
    })()`);
    assert.ok(width < 500 ? Math.abs(noteX - x) < 2 && noteY >= bottom : noteX > right && Math.abs(noteY - y) < 2);
    assert.ok(scrollWidth <= width, 'the definition note stays inside the viewport');
    assert.match(source, /^https:\/\/www\.pwc\.co\.uk\/.*#page=11$/);
    await chrome.navigate(origin + '/insights/comparisons/share-purchase-vs-asset-purchase/', width);
    assert.ok(await chrome.evaluate('document.querySelectorAll("tbody th[scope=row]").length >= 5 && document.documentElement.scrollWidth <= innerWidth'));
  }

  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await chrome.call('Emulation.setTouchEmulationEnabled', { enabled: true });
  await chrome.navigate(origin + '/journey/?touch=horizontal#milestone-global-airports-forum', 390, 844);
  assert.equal(await chrome.evaluate("document.querySelector('[data-journey-active]').id"), 'milestone-global-airports-forum');
  const scene = await chrome.evaluate(`(() => {
    const image = document.querySelector('[data-journey-active] .journey-visual').getBoundingClientRect();
    return { x: [image.right - 36, image.left + 36], y: (image.top + image.bottom) / 2 };
  })()`);
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: scene.x[0], y: scene.y }] });
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: scene.x[1], y: scene.y }] });
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitFor(() => chrome.evaluate("document.querySelector('[data-journey-active]').id === 'milestone-igcses'"), 'a sideways swipe advances the milestone strip');

  await chrome.navigate(origin + '/journey/?touch=vertical#journey-year-2024', 390, 844);
  const beforeSwipe = await chrome.evaluate(`(() => {
    const strip = document.querySelector('.journey-window').getBoundingClientRect();
    return { scroll: scrollY, y: Math.min(strip.bottom - 30, innerHeight - 55) };
  })()`);
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 173, y: beforeSwipe.y }] });
  for (const distance of [45, 105, 175]) {
    await chrome.call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 173, y: beforeSwipe.y - distance }] });
  }
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitFor(() => chrome.evaluate(`scrollY > ${beforeSwipe.scroll + 55} &&
    parseFloat(getComputedStyle(document.querySelector('.journey-track')).translate) < -55`), 'a phone scroll down advances the strip sideways');
  await chrome.call('Emulation.setTouchEmulationEnabled', { enabled: false });

  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await chrome.navigate(origin + '/journey/?motion=reduce#milestone-igcses', 390);
  assert.equal(await chrome.evaluate("document.querySelector('[data-journey-stage]').hasAttribute('data-journey-pinned')"), false);
  assert.equal(await chrome.evaluate("document.querySelectorAll('[data-journey-entry]:not([hidden])').length"), 12);
  assert.equal(await chrome.evaluate("getComputedStyle(document.querySelector('.journey-hero-art img')).animationName"), 'none');
  assert.equal(await chrome.evaluate("!!document.querySelector('#looking-ahead')"), true);

  for (const [route, shareButtons] of Object.entries({ '/': 0, '/about/': 0, '/journey/': 1, '/work/': 2, '/writing/': 1, '/contact/': 0 })) {
    await chrome.navigate(origin + route, 320);
    assert.equal(await chrome.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, route);
    assert.equal(await chrome.evaluate("document.querySelectorAll('[data-copy-section]').length"), shareButtons, route);
    if (route === '/') {
      assert.deepEqual(await chrome.evaluate(`Array.from(document.querySelectorAll('.home-contact-links a'), link => [
        link.textContent.trim(), link.getAttribute('href'), link.classList.contains('button-link'),
      ])`), [['Contact me', '/contact/', true]]);
      assert.equal(await chrome.evaluate("document.querySelector('#site-updates, footer [href=\"#site-updates\"]')"), null);
      assert.equal(await chrome.evaluate("!!document.querySelector('.home-work-list img[src=\"/images/coburn-palo-speaking.jpg\"]')"), true);
    }
    if (route === '/about/') {
      assert.deepEqual(await chrome.evaluate("Array.from(document.querySelectorAll('.language-group-learning dt'), node => node.textContent)"), ['German', 'Latin']);
      assert.match(await chrome.evaluate("document.querySelector('.language-group-learning .language-score').textContent"), /10/);
      assert.match(await chrome.evaluate("document.querySelector('.language-group-spoken .language-score').textContent"), /130/);
    }
  }
  await chrome.navigate(origin + '/work/unesco-ai-forum/', 390);
  assert.equal(await chrome.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  assert.equal(await chrome.evaluate("!!document.querySelector('.experience-opening-with-photo > figure img') && !!document.querySelector('.experience-identity .work-event-mark img')"), true);
  await chrome.navigate(origin + '/contact/', 320);
  await chrome.call('Browser.setDownloadBehavior', { behavior: 'deny', eventsEnabled: true });
  let downloads = 0;
  chrome.listeners.push(event => { if (event.method === 'Browser.downloadWillBegin') downloads++; });
  await chrome.evaluate("document.querySelector('.contact-save').focus()");
  await chrome.key('Enter', 'Enter', 13);
  assert.equal(await chrome.evaluate("document.querySelector('.contact-card-dialog').open"), true);
  assert.equal(downloads, 0);
  assert.equal(await chrome.evaluate('document.activeElement.id'), 'contact-card-note');
  await chrome.evaluate("const create=URL.createObjectURL;URL.createObjectURL=function(blob){window.savedContact=blob.text();return create.call(this,blob)};const n=document.querySelector('#contact-card-note');n.value='Met in Riyadh; follow up';n.dispatchEvent(new Event('input'));document.querySelector('.contact-card-actions button').click()");
  await waitFor(() => chrome.evaluate('!!window.savedContact'), 'contact card with note');
  assert.match(await chrome.evaluate('window.savedContact'), /NOTE:Met in Riyadh\\; follow up/);
  await waitFor(() => chrome.evaluate("!document.querySelector('.contact-card-dialog').open"), 'closing contact card dialog');
  assert.equal(await chrome.evaluate('document.activeElement.className'), 'contact-save');
  await chrome.evaluate("document.querySelector('.contact-save').click()");
  await chrome.evaluate("window.originalFetch=window.fetch;window.fetch=()=>Promise.reject(new TypeError('offline'));document.querySelector('.contact-card-actions button').click()");
  await waitFor(() => chrome.evaluate("document.querySelector('.contact-card-status').textContent.includes('Please try again')"), 'contact-card retry message');
  assert.equal(await chrome.evaluate("document.querySelector('#contact-card-note').value"), 'Met in Riyadh; follow up');
  assert.equal(await chrome.evaluate("document.querySelector('.contact-card-actions button').disabled"), false);
  await chrome.evaluate('window.fetch=window.originalFetch');
  await chrome.evaluate("document.querySelector('.contact-card-plain').click()");
  await waitFor(() => chrome.evaluate("!document.querySelector('.contact-card-dialog').open"), 'saving a plain contact card');
  await chrome.evaluate("document.querySelector('.contact-save').click()");
  await chrome.key('Escape', 'Escape', 27);
  await waitFor(() => chrome.evaluate("!document.querySelector('.contact-card-dialog').open"), 'cancelling contact card');
  await chrome.evaluate("const style=document.createElement('style');style.textContent='*{letter-spacing:.12em!important;word-spacing:.16em!important}';document.head.append(style)");
  assert.equal(await chrome.evaluate("const a=document.querySelector('.contact-address');a.scrollWidth<=a.clientWidth+1"), true);
  await chrome.call('Page.navigate', { url: origin + '/#edit' });
  await waitFor(() => chrome.evaluate("location.search === '?owner=1' && document.querySelector('.now-editor')?.open").catch(() => false), 'legacy editor link opens the isolated document');
  await waitFor(() => chrome.evaluate("document.querySelector('.now-editor').open"), 'editor opening');
  await chrome.evaluate("const t=document.querySelector('#now-editor-text');t.value='Browser test draft';t.dispatchEvent(new Event('input'))");
  await chrome.navigate(origin + '/about/', 390);
  await chrome.navigate(origin + '/?owner=1#edit', 390);
  assert.equal(await chrome.evaluate("document.querySelector('#now-editor-text').value"), 'Browser test draft');
  await chrome.key('Escape','Escape',27);
  await waitFor(() => chrome.evaluate("location.hash==='#now'"), 'focus return after closing the editor');
  await chrome.navigate(origin + '/writing/', 390);
  await chrome.evaluate("document.querySelector('[data-open-reader]').click()");
  const page = () => chrome.evaluate("document.querySelector('[data-page-status]').textContent");
  const initial = await page();
  await chrome.key('ArrowRight','ArrowRight',39);
  await waitFor(async () => (await page()) !== initial, 'keyboard page turn');
  await chrome.key('Escape','Escape',27);
  await waitFor(() => chrome.evaluate("!!document.querySelector('[data-inline-reader] [data-reader]')"), 'closing the reader');

  for (const [width, columns] of [[1440, 3], [800, 2]]) {
    await chrome.navigate(origin + '/work/?columns=' + columns + '#courses', width);
    assert.equal(await chrome.evaluate("document.querySelectorAll('#courses .course-column').length"), columns);
    const position = await chrome.evaluate(`(() => {
      const summary = document.querySelector('#course-sales-fundamentals summary');
      summary.scrollIntoView({ block: 'center', behavior: 'instant' });
      const box = summary.getBoundingClientRect();
      const groups = document.querySelectorAll('#courses .course-column');
      return {
        x: box.left + box.width / 2, y: box.top + box.height / 2,
        same: groups[0].lastElementChild.getBoundingClientRect().top + scrollY,
        neighbour: groups[1].lastElementChild.getBoundingClientRect().top + scrollY,
      };
    })()`);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await chrome.call('Input.dispatchMouseEvent', { type, x: position.x, y: position.y, button: 'left', clickCount: 1 });
    }
    assert.equal(await chrome.evaluate("document.querySelector('#course-sales-fundamentals details').open"), true);
    const [same, neighbour] = await chrome.evaluate("[...document.querySelectorAll('#courses .course-column')].map(group => group.lastElementChild.getBoundingClientRect().top + scrollY)");
    assert.ok(same > position.same, 'the expanded course moves its own column');
    assert.equal(neighbour, position.neighbour, 'the neighbouring column stays in place');
  }
  await chrome.navigate(origin + '/about/#education', 390);
  assert.equal(await chrome.evaluate("document.querySelectorAll('#experience .entry').length"), 1);
  assert.equal(await chrome.evaluate("document.querySelector('#courses, #capabilities')"), null);
  assert.deepEqual(await chrome.evaluate("[...document.querySelectorAll('.education-school .entry')].map(item => item.id)"), ['igcses', 'international-a-levels']);
  assert.equal(await chrome.evaluate("document.querySelector('.education-school > h3').textContent"), 'Al-Rowad International Schools');

  await chrome.navigate(origin + '/work/#evidence', 390);
  await chrome.evaluate("document.querySelector('[data-evidence-node=\"work:money2020-middle-east\"]').focus()");
  await chrome.key('Enter', 'Enter', 13);
  assert.deepEqual(await chrome.evaluate("[...document.querySelectorAll('[data-evidence-branch][data-evidence-topic-match]')].map(node => node.dataset.evidenceBranch)"), ['technology', 'business']);
  assert.equal(await chrome.evaluate("document.querySelector('[data-evidence-node=\"work:unesco-ai-forum\"]').hasAttribute('data-evidence-related')"), true);
  assert.equal(await chrome.evaluate("document.querySelector('[data-evidence-node=\"work:global-airports-forum\"]').hasAttribute('data-evidence-related')"), false);
  assert.match(await chrome.evaluate("document.querySelector('[data-evidence-selection] .eyebrow').textContent"), /Business \/ Technology/);
  await chrome.evaluate("document.querySelector('[data-evidence-filter=aviation]').click()");
  assert.equal(await chrome.evaluate("document.querySelector('[data-evidence-node=\"work:black-hat-mea\"]').closest('li').hidden"), true);
  assert.equal(await chrome.evaluate("document.querySelector('[data-evidence-node=\"work:global-airports-forum\"]').getAttribute('aria-current')"), 'true');
  await chrome.evaluate("document.querySelector('[data-evidence-node=\"course:course-aircraft-design\"]').click()");
  assert.equal(await chrome.evaluate("document.querySelector('[data-evidence-selection] h3').textContent"), 'Introduction to Aircraft Design');
  await chrome.evaluate("document.querySelector('[data-evidence-selection] a').click()");
  await waitFor(() => chrome.evaluate("location.hash === '#course-aircraft-design' && document.querySelector('#course-aircraft-design details')?.open"), 'opening course details from the map');
  assert.equal(await chrome.evaluate("!!document.querySelector('#course-aircraft-design a.entry-certificate[href^=\"https://\"]')"), true);
  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await chrome.evaluate(`
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: async value => { window.sectionShared = value; } },
    });
    document.querySelector('[data-copy-section=courses]').click();
  `);
  await waitFor(() => chrome.evaluate("document.querySelector('[data-copy-section=courses][data-copy-state=copied] [data-section-copy-label]')?.textContent === 'Copied'"), 'copy confirmation');
  assert.equal(await chrome.evaluate("getComputedStyle(document.querySelector('[data-copy-section=courses] .section-copy-check')).animationName"), 'section-copy-check-in');
  assert.equal(await chrome.evaluate('window.sectionShared'), origin + '/work/#courses');
  await chrome.evaluate(`
    navigator.clipboard.writeText = async () => { throw new Error('Clipboard blocked'); };
    document.querySelector('[data-copy-section=courses]').click();
  `);
  await waitFor(() => chrome.evaluate("document.querySelector('.section-link-dialog').open"), 'manual section link');
  assert.equal(await chrome.evaluate("document.querySelector('#section-link-url').value"), origin + '/work/#courses');
  await chrome.key('Escape', 'Escape', 27);

  await chrome.evaluate("document.querySelector('#course-crew-management summary').focus()");
  await chrome.key('Enter', 'Enter', 13);
  const courseMotion = await chrome.evaluate(`
    (() => {
      const details = document.querySelector('#course-crew-management details');
      const panel = details.querySelector('.entry-detail-panel');
      const [sizing] = panel.getAnimations();
      sizing.pause();
      sizing.currentTime = 150;
      return { state: details.dataset.disclosureState, height: panel.getBoundingClientRect().height, fullHeight: panel.scrollHeight };
    })()
  `);
  assert.equal(courseMotion.state, 'opening');
  assert.ok(courseMotion.height > 0 && courseMotion.height < courseMotion.fullHeight);
  await chrome.key('Enter', 'Enter', 13);
  await waitFor(() => chrome.evaluate("!document.querySelector('#course-crew-management details').open"), 'reversing the course animation');
  await chrome.evaluate("document.querySelector('#course-crew-management summary').click()");
  await waitFor(() => chrome.evaluate("document.querySelector('#course-crew-management details[open]:not([data-disclosure-state])') !== null"), 'course settles open');
  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  await chrome.call('Page.navigate', { url: origin + '/about/#capabilities' });
  await waitFor(() => chrome.evaluate("location.pathname === '/work/' && !!document.querySelector('#capabilities')"), 'old capabilities link finds the Experiences section');
  assert.doesNotMatch(await chrome.evaluate("document.querySelector('#capabilities').textContent"), /web development/i);
  assert.equal(await chrome.evaluate("document.querySelector('.capability .capability-example > a').getAttribute('href')"), '/work/lead-influence-workshop/');
  assert.match(await chrome.evaluate("document.querySelector('.capability p').textContent"), /workshop simulations/);
  await waitFor(() => chrome.evaluate("document.querySelector('#course-business-finance .entry-preview')?.hidden === false"), 'certificate preview control is ready');
  await chrome.evaluate('document.fonts.ready.then(() => true)');
  const previewPoint = await chrome.evaluate(`(() => {
    const button = document.querySelector('#course-business-finance .entry-preview');
    button.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = button.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  })()`);
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [previewPoint] });
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitFor(() => chrome.evaluate("document.querySelector('.certificate-dialog').open && document.querySelector('.certificate-dialog img').naturalWidth === 920"), 'first tap opens the original certificate excerpt');
  assert.equal(await chrome.evaluate("document.querySelector('.certificate-dialog-content a').getAttribute('href')"), 'https://alison.com/verify/640283d4a4');
  const viewerCenter = await chrome.evaluate(`(() => {
    const bounds = document.querySelector('.certificate-dialog-content .media-window').getBoundingClientRect();
    return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
  })()`);
  const pinch = distance => [-1, 1].map((side, id) => ({ id, x: viewerCenter.x + distance * side, y: viewerCenter.y }));
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pinch(45) });
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pinch(96) });
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitFor(() => chrome.evaluate("parseInt(document.querySelector('[data-certificate-level]').value) > 180"), 'pinch zoom enlarges the certificate');
  const beforePan = await chrome.evaluate("new DOMMatrix(getComputedStyle(document.querySelector('.certificate-dialog-content img')).transform).m41");
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [viewerCenter] });
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: viewerCenter.x + 30, y: viewerCenter.y }] });
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitFor(() => chrome.evaluate(`new DOMMatrix(getComputedStyle(document.querySelector('.certificate-dialog-content img')).transform).m41 > ${beforePan + 15}`), 'dragging pans the zoomed certificate');
  await chrome.evaluate("document.querySelector('[data-certificate-fit]').focus()");
  await chrome.key('Enter', 'Enter', 13);
  assert.equal(await chrome.evaluate("document.querySelector('[data-certificate-level]').value"), '100%');
  await chrome.key('Escape', 'Escape', 27);
  await waitFor(() => chrome.evaluate("!document.querySelector('.certificate-dialog').open"), 'closing the certificate preview');
  await chrome.navigate(origin + '/about/#igcses', 390);
  await chrome.evaluate("document.querySelector('#igcses .glossary-term').click()");
  assert.match(await chrome.evaluate("document.querySelector('#glossary-definition').textContent"), /International General Certificate/);
  await chrome.key('Escape', 'Escape', 27);
  assert.equal(await chrome.evaluate("document.querySelector('#glossary-definition').hidden"), true);

  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await chrome.navigate(origin + '/journey/?review=scroll#journey-year-2024', 1440);
  const journey = await chrome.evaluate(`(() => {
    const stage = document.querySelector('.journey-stage');
    const pin = parseFloat(stage.style.getPropertyValue('--journey-top'));
    const viewport = stage.querySelector('.journey-window');
    return {
      start: scrollY + stage.getBoundingClientRect().top - pin,
      travel: parseFloat(stage.style.getPropertyValue('--journey-travel')),
      horizontal: stage.querySelector('.journey-track').scrollWidth - viewport.clientWidth,
      pin, wheelY: Math.round(viewport.getBoundingClientRect().top + 70),
    };
  })()`);
  assert.ok(journey.travel > 2200 && journey.horizontal > journey.travel);
  assert.equal(await chrome.evaluate("document.querySelector('[data-journey-active]').id"), 'milestone-course-crew-management');
  await chrome.call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: journey.wheelY, deltaX: 0, deltaY: 360 });
  await waitFor(() => chrome.evaluate("parseFloat(getComputedStyle(document.querySelector('.journey-track')).translate) < -200"), 'a downwards mouse wheel moves the milestone strip sideways');
  await waitFor(() => chrome.evaluate("!document.documentElement.classList.contains('lenis-scrolling')"), 'the wheel scroll settles');
  assert.ok(await chrome.evaluate(`Math.abs(document.querySelector('.journey-heading').getBoundingClientRect().top - ${journey.pin}) < 3`));

  await chrome.evaluate(`scrollTo({top: ${journey.start + journey.travel * .52}, behavior: 'instant'})`);
  await waitFor(() => chrome.evaluate(`Math.abs(parseFloat(getComputedStyle(document.querySelector('.journey-track')).translate) + ${journey.horizontal * .52}) < 4 &&
    document.querySelector('[data-journey-chapter-link][aria-current]').hash === '#journey-year-2025'`), 'continuous scroll crosses years without a chapter click');
  await chrome.evaluate(`scrollTo({top: ${journey.start + journey.travel + 150}, behavior: 'instant'})`);
  await waitFor(() => chrome.evaluate(`document.querySelector('[data-journey-active]').id === 'milestone-unesco-ai-forum' &&
    document.querySelector('.journey-heading').getBoundingClientRect().top < ${journey.pin - 90}`), 'the page releases the pinned strip after the final milestone');
  await chrome.evaluate(`scrollTo({top: ${journey.start + journey.travel * .12}, behavior: 'instant'})`);
  await waitFor(() => chrome.evaluate("document.querySelector('[data-journey-chapter-link][aria-current]').hash === '#journey-year-2024'"), 'scrolling back reverses the strip');

  const chapter = await chrome.evaluate(`(() => {
    const link = document.querySelector('[data-journey-chapter-link][href="#journey-year-2025"]');
    const bounds = link.getBoundingClientRect();
    return { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 };
  })()`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await chrome.call('Input.dispatchMouseEvent', { type, ...chapter, button: 'left', clickCount: 1 });
  }
  await waitFor(() => chrome.evaluate("location.hash === '#journey-year-2025' && document.querySelector('[data-journey-active]').id === 'milestone-course-aircraft-design'"), 'one click opens the chosen year');
  assert.match(await chrome.evaluate("document.querySelector('[data-journey-active] .journey-visual img').src"), /aircraft-design\.webp$/);
  assert.match(await chrome.evaluate("document.querySelector('[data-journey-active] .journey-photo-credit').textContent"), /NASA/);
  await chrome.evaluate("document.querySelectorAll('[data-journey-step]')[1].focus({preventScroll:true})");
  await chrome.key('Enter', 'Enter', 13);
  assert.equal(await chrome.evaluate("document.querySelector('[data-journey-active]').id"), 'milestone-graduation-volunteering');
  await chrome.evaluate('history.back()');
  await waitFor(() => chrome.evaluate("document.querySelector('[data-journey-active]').id === 'milestone-course-aircraft-design'"), 'browser history restores the chosen year');
  await chrome.evaluate("document.querySelector('.journey-present-link').click()");
  await waitFor(() => chrome.evaluate("location.hash === '#in-progress' && document.querySelector('#in-progress').getBoundingClientRect().top < 130"), 'the present shortcut follows the full timeline');

  await chrome.call('Network.enable');
  await chrome.call('Network.setBlockedURLs', { urls: ['*journey.js*'] });
  await chrome.navigate(origin + '/journey/?fallback=1#milestone-igcses', 390);
  assert.equal(await chrome.evaluate("document.querySelectorAll('.journey-milestone:not([hidden])').length"), 12);
  assert.equal(await chrome.evaluate("document.querySelector('[data-journey-controls]').hidden"), true);
  assert.ok(await chrome.evaluate("document.querySelector('#milestone-igcses').getBoundingClientRect().top < 120"));
  await chrome.call('Network.setBlockedURLs', { urls: [] });
  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  await chrome.navigate(origin + '/contact/', 390);
  await chrome.evaluate(`
    const contact = document.querySelector('.contact-form');
    contact.elements.message.value = 'Keep this draft.';
    contact.elements.reason.value = 'Student opportunities';
    contact.elements.company.value = 'Example organisation';
    contact.elements._gotcha.value = 'Do not save the honeypot';
    contact.elements.reason.dispatchEvent(new Event('change', { bubbles: true }));
  `);
  assert.ok(await chrome.evaluate("!sessionStorage.getItem('portfolio-contact-draft').includes('_gotcha')"));
  await chrome.call('Page.reload', { ignoreCache: true });
  await waitFor(() => chrome.evaluate("document.querySelector('.contact-form-status')?.dataset.state === 'restored'"), 'the contact draft survives reloading');
  await chrome.navigate(origin + '/about/', 390);
  await chrome.navigate(origin + '/contact/', 390);
  assert.match(await chrome.evaluate("document.querySelector('#contact-message').placeholder"), /organisation.*deadline/);
  assert.equal(await chrome.evaluate("document.querySelector('#contact-message').value"), 'Keep this draft.');
  assert.equal(await chrome.evaluate("document.querySelector('#contact-company').value"), 'Example organisation');
  assert.equal(await chrome.evaluate("document.querySelector('.contact-form-details').open"), true);
  await chrome.evaluate("document.querySelector('.contact-form').reset()");
  assert.equal(await chrome.evaluate("document.querySelector('#contact-message').placeholder"), '');
  await chrome.evaluate(`(() => {
    const form = document.querySelector('.contact-form');
    for (const [name, value] of Object.entries({ name: 'Reader', email: 'reader@example.test', subject: 'Hello', message: 'First version' })) {
      form.elements[name].value = value;
    }
    window.fetch = () => new Promise(resolve => { window.finishContact = () => resolve(Response.json({ ok: true })); });
    form.requestSubmit();
    form.elements.message.value = 'Second version';
    window.finishContact();
  })()`);
  await waitFor(() => chrome.evaluate("document.querySelector('.contact-form-status').dataset.state === 'edited'"), 'separate confirmation for an edited message');
  assert.equal(await chrome.evaluate("document.querySelector('#contact-message').value"), 'Second version');
  assert.equal(await chrome.evaluate("document.querySelector('.contact-send').hidden"), false);
  await chrome.call('Page.reload', { ignoreCache: true });
  await waitFor(() => chrome.evaluate(`
    document.querySelector('.contact-form-status')?.dataset.state === 'restored' &&
    document.querySelector('#contact-message').value === 'Second version'
  `), 'edits made during sending remain in the draft');
  await chrome.evaluate(`
    window.fetch = async () => Response.json({}, { status: 500 });
    document.querySelector('.contact-form').requestSubmit();
  `);
  await waitFor(() => chrome.evaluate("document.querySelector('.contact-form-status').dataset.state === 'failure'"), 'contact send failure');
  assert.ok(await chrome.evaluate("sessionStorage.getItem('portfolio-contact-draft').includes('Second version')"));
  await chrome.evaluate(`
    window.fetch = async () => Response.json({ ok: true });
    document.querySelector('.contact-form').requestSubmit();
  `);
  await waitFor(() => chrome.evaluate("document.querySelector('.contact-form-status').dataset.state === 'sent'"), 'contact send success');
  assert.equal(await chrome.evaluate("sessionStorage.getItem('portfolio-contact-draft')"), null);
  await chrome.call('Page.reload', { ignoreCache: true });
  await waitFor(() => chrome.evaluate(`
    document.querySelector('.contact-form')?.noValidate &&
    !document.querySelector('.contact-form-status').dataset.state
  `), 'the cleared form reloads');
  assert.equal(await chrome.evaluate("document.querySelector('#contact-message').value"), '');

  const commandShortcut = () => chrome.key('k', 'KeyK', 75, 2);
  const paletteOpen = () => chrome.evaluate("document.querySelector('[aria-labelledby=command-title]').open");
  async function command(value) {
    await commandShortcut();
    assert.equal(await paletteOpen(), true);
    await chrome.evaluate('document.querySelector("#command-input").value = ' + JSON.stringify(value));
    await chrome.key('Enter', 'Enter', 13);
  }

  await commandShortcut();
  await waitFor(() => chrome.evaluate("location.pathname === '/contact/' && !document.querySelector('[data-command-unlock]').hidden"), 'unlock commands on Contact');
  await chrome.key('Escape', 'Escape', 27);
  await chrome.navigate(origin + '/?owner=1#edit', 390);
  await chrome.evaluate("document.querySelector('#now-editor-code').value = 'browser-test-code-only-1234'");
  await chrome.evaluate(`
    window.fetch = async (_url, options) => {
      if (JSON.parse(options.body).command !== 'unlock') throw new Error('Unexpected request');
      return Response.json({ expiresAt: Date.now() + 30000 });
    };
    document.querySelector('.command-unlock').click();
  `);
  await waitFor(() => chrome.evaluate("document.querySelector('[data-editor-status]').textContent.includes('unlocked')"), 'owner unlock');
  assert.equal(await chrome.evaluate("document.querySelector('#now-editor-code').value"), '');
  assert.ok(await chrome.evaluate("Number(localStorage.getItem('portfolio-tools-expires')) > Date.now()"));
  await chrome.evaluate(`
    window.fetch = async (_url, options) => {
      if (JSON.parse(options.body).command !== 'insights views') throw new Error('Unexpected request');
      return Response.json({ articles: [{title: 'Example article', week: 3, month: 11, total: 42}] });
    };
    document.querySelector('[data-open-article-views]').click();
  `);
  await waitFor(() => chrome.evaluate("document.querySelector('.command-views tbody tr')?.innerText.includes('42')"), 'article view report on mobile');
  assert.deepEqual(await chrome.evaluate("[...document.querySelector('.command-views tbody tr').cells].map(cell => cell.textContent)"), ['Example article', '3', '11', '42']);
  assert.equal(await chrome.evaluate("document.querySelector('.command-views-scroll').scrollWidth <= document.querySelector('.command-views-scroll').clientWidth"), true);
  await chrome.key('Escape', 'Escape', 27);
  await waitFor(() => chrome.evaluate("!document.querySelector('.command-views tbody').children.length"), 'clearing private rows on close');
  await chrome.evaluate("sessionStorage.removeItem('portfolio-tools-expires')");
  await waitFor(() => chrome.evaluate("location.hash === '#now'"), 'closing editor after unlock');
  await chrome.navigate(origin + '/writing/', 390);
  await command('preview now');
  await waitFor(() => chrome.evaluate("document.querySelector('.now-editor[data-preview]')?.open"), 'private draft preview');
  assert.match(await chrome.evaluate("document.querySelector('.now-draft-preview').textContent"), /Browser test draft/);
  await chrome.key('Escape', 'Escape', 27);
  await waitFor(() => chrome.evaluate("location.hash === '#now'"), 'closing draft preview');
  await chrome.evaluate("window.fetch = async () => Response.json({ pending: 2, confirmed: 1, notified: 0 })");
  await command('novel signups');
  await waitFor(() => chrome.evaluate("document.querySelector('[aria-labelledby=command-title] .command-feedback').textContent.includes('2 awaiting confirmation')"), 'novel signup totals');
  await chrome.key('Escape', 'Escape', 27);
  await waitFor(async () => !await paletteOpen(), 'closing owner commands');
  await chrome.evaluate("window.fetch = async () => { throw new Error('offline') }");
  await command('lock tools');
  await waitFor(() => chrome.evaluate("document.querySelector('[aria-labelledby=command-title] .command-feedback').textContent.includes('Try again')"), 'failed lock remains visible');
  assert.equal(await paletteOpen(), true);
  await chrome.evaluate("window.fetch = async () => Response.json({ locked: true })");
  await chrome.key('Enter', 'Enter', 13);
  await waitFor(async () => !await paletteOpen(), 'locking owner commands');
  assert.equal(await chrome.evaluate("Number(localStorage.getItem('portfolio-tools-expires'))"), 0);
  await commandShortcut();
  await waitFor(() => chrome.evaluate("!document.querySelector('[data-command-unlock]').hidden"), 'lock requires the publishing code again');
  await chrome.key('Escape', 'Escape', 27);
  await chrome.evaluate("localStorage.setItem('portfolio-tools-expires', String(Date.now() + 30000))");
  await commandShortcut();
  assert.equal(await paletteOpen(), true);
  await chrome.key('Escape', 'Escape', 27);
  await chrome.evaluate("localStorage.setItem('portfolio-tools-expires', String(Date.now() - 1000))");
  await commandShortcut();
  await waitFor(() => chrome.evaluate("location.hash === '#now' && !document.querySelector('[data-command-unlock]').hidden"), 'the inline unlock prompt opens after expiry');

  await chrome.navigate(origin + '/?owner=1&publish-preview=1#edit', 390);
  await chrome.evaluate(`
    const nowDialog = document.querySelector('.now-editor');
    window.fetch = async () => Response.json({
      date: '2026-11-26', dateLabel: '26 November 2026', revision: 3,
      paragraphs: ['A new first line. More detail follows.', 'Another paragraph.'],
      preview: 'A new first line.',
    });
    nowDialog.querySelector('#now-editor-text').value = 'A new first line. More detail follows.';
    nowDialog.querySelector('#now-editor-code').value = 'browser-test-code-only';
    nowDialog.querySelector('form').requestSubmit();
  `);
  await waitFor(() => chrome.evaluate("document.querySelector('[data-now-preview]').textContent === 'A new first line.'"), 'published Now note refreshes the homepage intro');

  assert.deepEqual(errors, []);
  console.log('Browser checks passed for mobile layout, the contact form and card, draft recovery, the reader, evidence, credentials, sharing, glossary, Journey and owner commands.');
} finally {
  try { await chrome?.close(); } finally { server.closeAllConnections(); server.close(); }
}
