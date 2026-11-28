import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../public/google-analytics.js', import.meta.url), 'utf8');
const simpleSource = await readFile(new URL('../public/simple-analytics.js', import.meta.url), 'utf8');
const origin = 'https://portfolio.example';
const customOrigin = 'https://custom.example';
const claritySource = await readFile(new URL('../public/clarity.js', import.meta.url), 'utf8');
const measurementId = 'G-TEST123';

function loadAnalytics({ pageOrigin = origin, hash = '', search = '', privacy = {}, savedChoice } = {}, scriptSource = source) {
  const scripts = [];
  const window = {};
  let storageReads = 0;
  const context = {
    window,
    location: { origin: pageOrigin, pathname: '/', hash, search },
    URLSearchParams,
    navigator: privacy,
    document: {
      currentScript: { dataset: {
        ga4Id: measurementId, clarityProject: 'sample', analyticsOrigin: origin, analyticsCustomOrigin: customOrigin,
      } },
      createElement: () => ({}),
      head: { append: script => scripts.push(script) },
    },
    localStorage: {
      getItem() {
        storageReads++;
        return savedChoice;
      },
    },
  };
  runInNewContext(scriptSource, context);
  return { window, scripts, storageReads };
}

test('Google Analytics starts automatically without a saved choice or a preference control', () => {
  for (const savedChoice of [null, 'denied', 'granted']) {
    const { window, scripts, storageReads } = loadAnalytics({ savedChoice });
    assert.equal(storageReads, 0);
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0].src, `https://www.googletagmanager.com/gtag/js?id=${measurementId}`);
    assert.equal(scripts[0].async, true);
    assert.equal(window[`ga-disable-${measurementId}`], false);
    assert.equal(window.dataLayer.length, 3);
    assert.equal(window.dataLayer[0][2].analytics_storage, 'granted');
    assert.equal(window.dataLayer[0][2].ad_storage, 'denied');
    const config = window.dataLayer[2];
    assert.equal(config[0], 'config');
    assert.equal(config[1], measurementId);
    assert.equal(config[2].allow_google_signals, false);
    assert.equal(config[2].allow_ad_personalization_signals, false);
  }
});

test('automatic analytics still excludes previews, direct editor links and browser privacy signals', () => {
  for (const options of [
    { pageOrigin: 'http://localhost:4173' },
    { pageOrigin: 'https://preview.example' },
    { hash: '#edit' },
    { hash: '#preview-now' },
    { search: '?owner=1' },
    { privacy: { globalPrivacyControl: true } },
    { privacy: { doNotTrack: '1' } },
  ]) {
    const { window, scripts } = loadAnalytics(options);
    assert.equal(scripts.length, 0);
    assert.equal(window.gtag, undefined);
    assert.equal(loadAnalytics(options, simpleSource).scripts.length, 0);
  }
});

test('Simple Analytics loads one asynchronous script on the configured domain', () => {
  const { scripts } = loadAnalytics({}, simpleSource);
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, 'https://scripts.simpleanalyticscdn.com/latest.js');
  assert.equal(scripts[0].async, true);
  assert.equal(loadAnalytics({ pageOrigin: customOrigin }, simpleSource).scripts.length, 0);
});

test('Google Analytics and Clarity both recognise the original and custom domains', () => {
  for (const pageOrigin of [origin, customOrigin]) {
    assert.equal(loadAnalytics({ pageOrigin }).scripts.length, 1);
    assert.equal(loadAnalytics({ pageOrigin }, claritySource).scripts[0].src, 'https://www.clarity.ms/tag/sample');
  }
});
