import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { writeFile, mkdir } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { browser, waitFor } from './browser-client.mjs';
import { createSiteServer } from './server.mjs';

const server = createSiteServer(resolve('dist')).listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const chrome = await browser();
const errors = [];
const results = [];
const capture = process.env.MOTION_CAPTURE_DIR;
try {
  await chrome.call('Page.enable');
  await chrome.call('Runtime.enable');
  chrome.listeners.push(event => {
    if (event.method === 'Runtime.exceptionThrown') errors.push(event.params.exceptionDetails.text);
    if (event.method === 'Log.entryAdded' && event.params.entry.level === 'error') errors.push(event.params.entry.text);
  });
  await chrome.call('Log.enable');
  await chrome.call('Page.addScriptToEvaluateOnNewDocument', { source: `
    addEventListener('pagereveal', event => {
      window.motionResult = { native: !!event.viewTransition };
      if (event.viewTransition) event.viewTransition.ready.then(() => {
        Object.assign(window.motionResult, {
          ready: true,
          kind: document.documentElement.dataset.routeMotion,
          names: [...document.querySelectorAll('[style]')].map(node => node.style.viewTransitionName || node.style.getPropertyValue('--route-panel-name')).filter(Boolean),
          rootCapture: getComputedStyle(document.documentElement).viewTransitionName,
          headerCapture: getComputedStyle(document.querySelector('.site-header, .novel-header')).viewTransitionName,
          inert: document.body.inert,
          hasLine: !!document.querySelector('.route-line'),
        });
      }).catch(error => { window.motionResult.error = String(error); });
    });
  ` });

  function positionOf(selector) {
    return chrome.evaluate(`(() => {
      const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    })()`);
  }

  async function press(selector, touch = false) {
    const point = await positionOf(selector);
    if (touch) {
      await chrome.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await chrome.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await chrome.call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
      }
    }
  }

  async function checkHomeAnchor(touch) {
    const selector = '.home-opening a[href="#selected-work"]';
    const { start, end } = await chrome.evaluate(`(() => {
      document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'center', behavior: 'instant' });
      const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
      return { start: scrollY, end: scrollY + document.querySelector('#selected-work').getBoundingClientRect().top - padding };
    })()`);
    assert.ok(end > start + 40, 'the anchor test starts above the destination');
    await press(selector, touch);
    await waitFor(() => chrome.evaluate(`location.hash === '#selected-work' && scrollY > ${start + 3} && scrollY < ${end - 3}`), 'homepage shortcut scrolls through intermediate positions');
    await waitFor(() => chrome.evaluate(`Math.abs(scrollY - ${end}) < 3 && document.activeElement.id === 'selected-work'`), 'homepage shortcut settles below the header');
  }

  async function clickRoute(selector, path, type, shared, width) {
    if (selector.startsWith('.nav ')) {
      const menuClosed = await chrome.evaluate("const menu=document.querySelector('.menu');menu?.offsetWidth > 0 && menu.getAttribute('aria-expanded') !== 'true'");
      if (menuClosed) await press('.menu', width <= 390);
    }
    await chrome.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center',behavior:'instant'})`);
    await pause(100);
    await press(selector, width <= 390);
    await waitFor(() => chrome.evaluate(`location.pathname===${JSON.stringify(path)} && window.motionResult?.ready`), 'transition to ' + path);
    const result = await chrome.evaluate('window.motionResult');
    assert.equal(result.kind, type, path);
    assert.ok(!result.names.includes('route-author'), 'the name does not carry between pages');
    if (shared) assert.ok(result.names.includes(shared), path + ' shared element');
    assert.equal(result.inert, false, path + ' destination accepts input during handover');
    assert.equal(result.hasLine, false, 'destination has no navigation line');
    assert.equal(result.rootCapture, 'none', 'the old page cannot cover the destination links');
    assert.equal(result.headerCapture, 'none', 'navigation always displays the live links');
    if (capture && shared) {
      await mkdir(capture, { recursive: true });
      const shot = await chrome.call('Page.captureScreenshot', { format: 'png' });
      await writeFile(resolve(capture, type + '-' + width + '.png'), Buffer.from(shot.data, 'base64'));
    }
    if (type === 'contact' && shared) {
      await press('#contact-name', width === 390);
      assert.equal(await chrome.evaluate('document.activeElement.id'), 'contact-name', 'first press focuses the arriving form');
    }
    await waitFor(() => chrome.evaluate("!document.documentElement.dataset.routeMotion && !document.querySelector('.route-line')"), 'transition cleanup');
    assert.equal(await chrome.evaluate('document.body.inert'), false, 'interaction resumes');
    if (path === '/') {
      assert.equal(await chrome.evaluate("getComputedStyle(document.querySelector('.name-line span')).animationName"), 'none', 'the homepage intro does not replay after a transition');
    }
    assert.equal(await chrome.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, path);
    if (type === 'contact' && shared && width === 390) {
      assert.equal(await chrome.evaluate("document.querySelector('.contact-form-panel').getBoundingClientRect().top < innerHeight * .3"), true);
    }
    results.push({ path, width, type, shared: shared || null });
  }

  for (const width of [390, 1440]) {
    await chrome.navigate(origin + '/about/', width);
    await chrome.evaluate("sessionStorage.setItem('subhan-intro-seen','1')");
    await pause(550);
    await clickRoute('.nav a[href="/"]', '/', 'fade', null, width);
    await clickRoute('.text-actions a[href="/about/"]', '/about/', 'fade', null, width);
    await clickRoute('.nav a[href="/journey/"]', '/journey/', 'fade', null, width);
    await clickRoute('.nav a[href="/contact/"]', '/contact/', 'contact-card', 'route-card', width);
    await clickRoute('.nav a[href="/about/"]', '/about/', 'fade', null, width);
    await clickRoute('.footer-contact', '/contact/', 'contact', 'route-contact', width);
    await clickRoute('.footer-link[href="/work/"]', '/work/', 'fade', null, width);
    const eventCard = '[data-event-toggle="spread-money2020-middle-east"]';
    await chrome.evaluate(`document.querySelector(${JSON.stringify(eventCard)}).scrollIntoView({block:'center',behavior:'instant'})`);
    await press(eventCard, width <= 390);
    assert.equal(await chrome.evaluate("location.pathname"), '/work/', 'event opens on the same page');
    assert.equal(await chrome.evaluate("document.querySelector('#spread-money2020-middle-east').hidden"), false, 'first press opens the spread');
    if (width > 760) {
      assert.ok(await chrome.evaluate(`(() => {
        const spread = document.querySelector('#spread-money2020-middle-east');
        const row = spread.parentElement;
        const cards = [...row.querySelectorAll('.work-event')].map(card => card.getBoundingClientRect());
        return cards[0].top === cards[1].top && spread.getBoundingClientRect().top >= cards[1].bottom;
      })()`), 'desktop spread opens underneath both cards');
    }
    await clickRoute('#spread-money2020-middle-east .button-link', '/work/money2020-middle-east/', 'event', 'route-event', width);
    assert.equal(await chrome.evaluate("document.querySelector('.breadcrumb').textContent.trim()"), 'Back to event summary');
    await chrome.evaluate("document.querySelector('.breadcrumb').scrollIntoView({block:'center',behavior:'instant'})");
    await press('.breadcrumb a', width <= 390);
    await waitFor(() => chrome.evaluate("location.pathname==='/work/' && !document.documentElement.dataset.routeMotion"), 'Back to Work');
    await waitFor(() => chrome.evaluate(`!document.querySelector('#spread-money2020-middle-east').hidden &&
      Math.abs(history.state.eventSummary.y - scrollY) < 3`), 'the original expanded event and scroll position');
    await clickRoute('.wordmark', '/', 'fade', null, width);
    await clickRoute('.home-writing-layout .button-link', '/writing/', 'book', 'route-book', width);
    await clickRoute('.novel-back', '/', 'book', 'route-book', width);
  }

  for (const width of [320, 2144]) {
    await chrome.navigate(origin + '/about/', width);
    await clickRoute('.footer-link[href="/work/"]', '/work/', 'fade', null, width);
  }

  await chrome.navigate(origin + '/work/money2020-middle-east/?from=summary', 390);
  await press('.breadcrumb a', true);
  await waitFor(() => chrome.evaluate("location.pathname === '/work/' && location.hash === '#spread-money2020-middle-east' && document.querySelector('#spread-money2020-middle-east')?.hidden === false"), 'direct write-up link returns to its specific summary');

  await chrome.navigate(origin + '/about/', 390);
  const menuTop = await chrome.evaluate("document.querySelector('.menu').getBoundingClientRect().top");
  await press('.menu', true);
  assert.equal(await chrome.evaluate("document.querySelector('.menu').getAttribute('aria-expanded')"), 'true');
  await press('.menu', true);
  assert.equal(await chrome.evaluate("document.querySelector('.menu').getAttribute('aria-expanded')"), 'false');
  await press('.menu', true);
  assert.equal(await chrome.evaluate("document.querySelector('.header-nav').hidden"), false, 'a second tap reopens the menu immediately');
  assert.equal(await chrome.evaluate("document.querySelector('.menu').getBoundingClientRect().top"), menuTop, 'menu control stays under the same touch target');
  await press('.menu', true);
  await waitFor(() => chrome.evaluate("document.querySelector('.header-nav').hidden"), 'menu settles closed');

  await chrome.navigate(origin + '/work/', 466);
  const headerBottom = await chrome.evaluate("document.querySelector('.site-header').getBoundingClientRect().bottom");
  await press('.menu');
  const contactIsClickable = await chrome.evaluate(`(() => {
    const menu = document.querySelector('.header-nav');
    const link = menu.querySelector('a[href="/contact/"]');
    const bounds = link.getBoundingClientRect();
    // Freeze the opening frame so this tests a quick press even on a slow runner.
    for (const animation of menu.getAnimations()) {
      animation.pause();
      animation.currentTime = 0;
    }
    return document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)?.closest('a') === link;
  })()`);
  assert.equal(contactIsClickable, true, 'the bottom link is clickable in the first frame of the menu');
  assert.equal(await chrome.evaluate("document.querySelector('.site-header').getBoundingClientRect().bottom"), headerBottom, 'the menu does not move the page');
  await press('.nav a[href="/contact/"]');
  await waitFor(() => chrome.evaluate("location.pathname === '/contact/' && document.readyState === 'complete'"), 'first mouse press on the bottom menu link');

  await chrome.navigate(origin + '/contact/', 390);
  await chrome.evaluate("document.querySelector('.contact-save').scrollIntoView({block:'center',behavior:'instant'})");
  await press('.contact-save', true);
  await waitFor(() => chrome.evaluate("document.querySelector('.contact-card-dialog').open"), 'contact card opens');
  await chrome.key('Escape', 'Escape', 27);
  await chrome.evaluate("document.querySelector('#contact-name').scrollIntoView({block:'center',behavior:'instant'})");
  await press('#contact-name', true);
  assert.equal(await chrome.evaluate('document.activeElement.id'), 'contact-name', 'the dismissing dialog does not steal the next tap');

  await chrome.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{}}});document.querySelector('[data-copy-email]').scrollIntoView({block:'center',behavior:'instant'})");
  await press('[data-copy-email]', true);
  await waitFor(() => chrome.evaluate("document.querySelector('[data-copy-email]').dataset.copyState==='copied'"), 'copy confirmation');
  await chrome.evaluate(`
    window.fetch = async () => Response.json({ ok: true });
    for (const [name,value] of Object.entries({name:'Browser check',email:'check@example.com',subject:'Motion check',message:'Local test'})) document.querySelector('.contact-form [name='+name+']').value=value;
    document.querySelector('.contact-send').scrollIntoView({block:'center'});
    document.querySelector('.contact-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  `);
  await waitFor(() => chrome.evaluate("document.querySelector('.contact-form-status').dataset.state==='sent'"), 'send confirmation');
  assert.equal(await chrome.evaluate("document.querySelector('.contact-form .contact-send').hidden"), true);
  assert.equal(await chrome.evaluate("document.querySelector('.contact-form .contact-send').getBoundingClientRect().height"), 0);
  await chrome.evaluate("const field=document.querySelector('#contact-message');field.value='Another message';field.dispatchEvent(new Event('input',{bubbles:true}))");
  assert.equal(await chrome.evaluate("document.querySelector('.contact-form .contact-send').hidden"), false);

  for (const width of [390, 1440]) {
    await chrome.navigate(origin + '/writing/', width);
    await chrome.evaluate("document.querySelector('.shelf-book').scrollIntoView({block:'center',behavior:'instant'})");
    await press('.shelf-book', width === 390);
    await waitFor(() => chrome.evaluate("document.querySelector('.novel-reader-dialog').open && !document.querySelector('[data-reader]').classList.contains('reader-opening')"), 'cover opening');
    const originalStatus = await chrome.evaluate("document.querySelector('[data-page-status]').textContent");
    const originalPages = await chrome.evaluate("[...document.querySelectorAll('[data-spread] > [data-leaf]')].filter(n=>!n.hidden).map(n=>n.dataset.leaf)");
    await press('[data-page-step="1"]', width === 390);
    await waitFor(() => chrome.evaluate("!!document.querySelector('.reader-turn.next')"), 'forward page turn');
    assert.equal(await chrome.evaluate("document.querySelector('[data-page-status]').textContent"), originalStatus, 'page number waits for the turn');
    assert.deepEqual(await chrome.evaluate("[...document.querySelectorAll('[data-spread] > [data-leaf]')].filter(n=>!n.hidden).map(n=>n.dataset.leaf)"), originalPages, 'destination text stays hidden during the turn');
    assert.equal(await chrome.evaluate("document.querySelector('[data-reader]').getAttribute('aria-busy')"), 'true');
    assert.equal(await chrome.evaluate("document.querySelector('.novel-reader-dialog').scrollWidth > innerWidth"), false, 'turning sheet stays inside the viewport');
    await waitFor(() => chrome.evaluate("!document.querySelector('.reader-turn')"), 'forward turn completion');
    assert.notEqual(await chrome.evaluate("document.querySelector('[data-page-status]').textContent"), originalStatus);
    await chrome.key('ArrowLeft', 'ArrowLeft', 37);
    await waitFor(() => chrome.evaluate("!!document.querySelector('.reader-turn.previous')"), 'reverse page turn');
    await chrome.key('Escape', 'Escape', 27);
    await waitFor(() => chrome.evaluate("!document.querySelector('.novel-reader-dialog').open && !document.querySelector('[data-moving-copy]') && !document.body.classList.contains('novel-scroll-locked')"), 'interrupted reader cleanup');
  }

  for (const width of [390, 1440]) {
    await chrome.navigate(origin + '/about/', width);
    await press('.wordmark', width === 390);
    await waitFor(() => chrome.evaluate("location.pathname==='/' && window.motionResult?.ready"), 'first rapid navigation');
    if (width === 390) {
      await press('.menu', true);
      assert.equal(await chrome.evaluate("document.querySelector('.menu').getAttribute('aria-expanded')"), 'true', 'one tap opens the arriving menu');
    }
    await press('.nav a[href="/about/"]', width === 390);
    await waitFor(() => chrome.evaluate("location.pathname==='/about/' && window.motionResult?.ready"), 'second rapid navigation');
    await waitFor(() => chrome.evaluate("!document.documentElement.dataset.routeMotion"), 'rapid navigation cleanup');
  }

  // Turning off the source opt-in exercises the ordinary-navigation fallback.
  await chrome.evaluate(`
    const style = document.createElement('style');
    style.textContent = '@view-transition { navigation: none; }';
    document.head.append(style);
    new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  `);
  await chrome.evaluate("document.querySelector('.footer-contact').click()");
  await waitFor(() => chrome.evaluate("location.pathname==='/contact/' && window.motionResult"), 'fallback navigation');
  assert.equal(await chrome.evaluate('window.motionResult.native'), false, 'source opted out of the view transition');
  assert.equal(await chrome.evaluate("document.body.inert || !!document.querySelector('.route-line')"), false);

  await chrome.navigate(origin + '/about/?motion=menu', 1440);
  const experiencesLink = '.nav a[href="/work/"]';
  const linkCenter = await positionOf(experiencesLink);
  await chrome.call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...linkCenter });
  await waitFor(() => chrome.evaluate(`new DOMMatrix(getComputedStyle(document.querySelector('.top-menu-highlight')).transform).a > 1.05`), 'navigation highlight stretches in motion');
  assert.deepEqual(await positionOf(experiencesLink), linkCenter, 'the hover effect never moves the click target');
  assert.equal(await chrome.evaluate(`getComputedStyle(document.querySelector('.top-menu-highlight')).pointerEvents`), 'none');
  await press(experiencesLink);
  await waitFor(() => chrome.evaluate("location.pathname === '/work/' && document.readyState === 'complete'"), 'first click while the highlight is moving');

  await chrome.navigate(origin + '/about/?motion=wheel', 1440);
  await waitFor(() => chrome.evaluate("document.documentElement.classList.contains('lenis')"), 'desktop momentum starts');
  assert.equal(await chrome.evaluate('getComputedStyle(document.documentElement).scrollBehavior'), 'smooth');
  await chrome.call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 720, y: 460, deltaX: 0, deltaY: 320 });
  await waitFor(() => chrome.evaluate("scrollY > 5 && scrollY < 270 && document.documentElement.classList.contains('lenis-smooth')"), 'wheel movement eases into position');
  await waitFor(() => chrome.evaluate("Math.abs(scrollY - 288) < 2 && !document.documentElement.classList.contains('lenis-smooth')"), 'wheel momentum settles at the intended distance');
  await chrome.call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 720, y: 460, deltaX: 0, deltaY: 320 });
  await waitFor(() => chrome.evaluate("scrollY > 288 && document.documentElement.classList.contains('lenis-smooth')"), 'a second wheel impulse');
  await press('.nav a[href="/journey/"]');
  await waitFor(() => chrome.evaluate("location.pathname === '/journey/' && document.readyState === 'complete'"), 'one click during scroll momentum');

  await chrome.navigate(origin + '/?motion=home-anchor', 1440);
  await checkHomeAnchor(false);
  await chrome.navigate(origin + '/?motion=stage', 1440);
  const scene = await chrome.evaluate(`(() => {
    const stage = document.querySelector('.experience-stage');
    const pin = parseFloat(stage.style.getPropertyValue('--experience-top'));
    return {
      pin, start: stage.getBoundingClientRect().top + scrollY - pin,
      travel: parseFloat(stage.style.getPropertyValue('--experience-travel')),
      screen: [innerWidth, innerHeight],
      coarse: matchMedia('(pointer: coarse)').matches,
    };
  })()`);
  assert.ok(scene.travel > 600, 'desktop experiences have sideways travel ' + JSON.stringify(scene));
  await chrome.evaluate(`scrollTo({top: ${scene.start + scene.travel / 2}, behavior: 'instant'})`);
  await waitFor(() => chrome.evaluate(`Math.abs(parseFloat(getComputedStyle(document.querySelector('.experience-track')).translate) + ${scene.travel / 2}) < 3`), 'scrolling moves the experience track sideways');
  assert.ok(await chrome.evaluate(`Math.abs(document.querySelector('.home-section-heading').getBoundingClientRect().top - ${scene.pin}) < 3`), 'the Selected experiences heading stays in view');
  await chrome.evaluate(`scrollTo({top: ${scene.start}, behavior: 'instant'}); document.querySelector('.experience-track .featured-project .project-action').focus({preventScroll: true})`);
  await chrome.key('Tab', 'Tab', 9);
  await waitFor(() => chrome.evaluate(`(() => {
    const link = document.activeElement;
    const bounds = link.getBoundingClientRect();
    const windowBox = document.querySelector('.experience-window').getBoundingClientRect();
    return link.matches('.home-work-list .project-action') && bounds.left >= windowBox.left && bounds.right <= windowBox.right;
  })()`), 'tabbing brings the next panel and its link into view');

  for (const target of ['graduation-volunteering', 'unesco-ai-forum', 'lead-influence-workshop']) {
    const selector = `.experience-jumps a[href="#selected-${target}"]`;
    await press(selector);
    await waitFor(() => chrome.evaluate(`(() => {
      const link = document.querySelector(${JSON.stringify(selector)});
      const card = document.querySelector(link.hash).getBoundingClientRect();
      const viewport = document.querySelector('.experience-window').getBoundingClientRect();
      return link.getAttribute('aria-current') === 'location' && card.left >= viewport.left - 2 && card.right <= viewport.right + 2;
    })()`), 'a single press brings the full ' + target + ' card into view');
  }

  await chrome.call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await chrome.navigate(origin + '/?motion=touch', 390, 844);
  assert.equal(await chrome.evaluate("document.querySelector('.experience-stage').hasAttribute('data-pinned')"), false, 'the phone layout reads vertically');
  assert.equal(await chrome.evaluate('getComputedStyle(document.documentElement).scrollBehavior'), 'auto');
  assert.equal(await chrome.evaluate("document.querySelector('.scroll-reveal')"), null);
  assert.equal(await chrome.evaluate("performance.getEntriesByType('resource').some(entry => entry.name.includes('/vendor/lenis-'))"), false, 'phones skip the smoothing library');
  await checkHomeAnchor(true);
  await chrome.navigate(origin + '/?motion=touch-swipe', 390, 844);
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 670 }] });
  for (const y of [630, 575, 518, 465]) {
    await chrome.call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y }] });
    await pause(24);
  }
  const swipePosition = await chrome.evaluate('scrollY');
  assert.ok(swipePosition > 100, 'a real swipe moves the page');
  await chrome.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await chrome.evaluate("document.documentElement.classList.contains('lenis')"), false, 'the browser owns the swipe');
  await waitFor(() => chrome.evaluate(`new Promise(resolve => {
    const position = scrollY;
    setTimeout(() => resolve(scrollY === position), 180);
  })`), 'native scrolling settles before the next tap');
  await press('.menu', true);
  await press('.nav a[href="/contact/"]', true);
  await waitFor(() => chrome.evaluate("location.pathname === '/contact/' && document.readyState === 'complete'"), 'one tap on a link after a swipe');
  await chrome.call('Emulation.setTouchEmulationEnabled', { enabled: false });

  await chrome.navigate(origin + '/?motion=mobile-anchor', 390);
  await chrome.evaluate("document.querySelector('.experience-jumps').scrollIntoView({block:'center',behavior:'instant'})");
  await press('.experience-jumps a[href="#selected-graduation-volunteering"]', true);
  await waitFor(() => chrome.evaluate("location.hash === '#selected-graduation-volunteering' && Math.abs(document.querySelector('#selected-graduation-volunteering').getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) < 3"), 'mobile link scrolls down to the volunteering card');

  await chrome.navigate(origin + '/work/unesco-ai-forum/', 390);
  assert.match(await chrome.evaluate("document.querySelector('.experience-question').textContent"), /Who is accountable/);
  await chrome.evaluate("document.querySelector('.photo-reference').scrollIntoView({block:'center',behavior:'instant'})");
  await press('.photo-reference a', true);
  await waitFor(() => chrome.evaluate("location.hash === '#photo-1' && document.querySelector('#photo-1').getBoundingClientRect().top < 130"), 'article photo reference jumps to the numbered figure');
  assert.match(await chrome.evaluate("document.querySelector('#photo-1 figcaption').textContent"), /Photo 1.*Saudi Press Agency/);
  await chrome.evaluate("document.querySelector('.related-experience').scrollIntoView({block:'center',behavior:'instant'})");
  await press('.related-experience > a', true);
  await waitFor(() => chrome.evaluate("location.pathname === '/work/money2020-middle-east/' && !!document.querySelector('.experience-question')"), 'related experience opens the Money20/20 write-up');
  assert.match(await chrome.evaluate("document.querySelector('.experience-question').textContent"), /AI agent prove it has permission/);

  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await chrome.navigate(origin + '/about/', 390);
  assert.equal(await chrome.evaluate("document.documentElement.classList.contains('lenis') || !!document.querySelector('[data-menu-motion]')"), false);
  await chrome.evaluate("document.querySelector('.footer-contact').click()");
  await waitFor(() => chrome.evaluate("location.pathname==='/contact/' && document.readyState==='complete'"), 'reduced motion navigation');
  assert.equal(await chrome.evaluate("!!document.querySelector('.route-line')"), false);
  assert.deepEqual(errors, []);
  console.log('Passed ' + results.length + ' native page transitions, plus first-click navigation, desktop wheel momentum, native phone scrolling, the desktop scroll showcase, copy/send responses, reader turns, fallback and reduced motion.');
} finally {
  try { await chrome.close(); } finally { server.closeAllConnections(); server.close(); }
}
