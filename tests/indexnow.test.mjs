import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedUrls, submitUrls, waitForProduction } from '../scripts/indexnow.mjs';

const origin = 'https://msubhan.me';
const key = '0123456789abcdef';
const keyLocation = origin + '/' + key + '.txt';
const home = origin + '/';
const about = origin + '/about/';
const added = origin + '/new/';
const removed = origin + '/old/';
const hash = character => character.repeat(64);
const previous = { [home]: hash('a'), [about]: hash('b'), [removed]: hash('c') };
const current = { [home]: hash('d'), [about]: hash('b'), [added]: hash('e') };

test('IndexNow includes additions, HTML changes and deletions once', () => {
  assert.deepEqual(changedUrls(previous, current), [home, added, removed]);
  assert.deepEqual(changedUrls(current, current), []);
  assert.deepEqual(changedUrls({}, current), [home, about, added]);
});

test('IndexNow waits for the matching production manifest and the public key', async () => {
  const seen = [];
  const replies = [
    new Response(JSON.stringify(previous)),
    new Response(JSON.stringify(current)),
    new Response('still deploying', { status: 404 }),
    new Response(JSON.stringify(current)),
    new Response(key),
  ];
  const result = await waitForProduction({
    origin, key, current, sha: 'release123',
    request: async url => { seen.push(url); return replies.shift(); },
    sleep: async () => {},
  });
  assert.equal(result, keyLocation);
  const manifest = origin + '/indexnow-manifest.json?release=release123';
  assert.deepEqual(seen, [manifest, manifest, keyLocation, manifest, keyLocation]);
});

test('IndexNow refuses to proceed while an old release is still live', async () => {
  await assert.rejects(waitForProduction({
    origin, key, current, sha: 'release123', deadline: Date.now(),
    request: async () => new Response(JSON.stringify(previous)),
  }), /different page manifest/);
});

test('IndexNow sends changed and removed URLs in one POST and accepts HTTP 202', async () => {
  const urls = changedUrls(previous, current);
  const requests = [];
  await submitUrls({
    origin, key, keyLocation, urls,
    request: async (url, options) => {
      requests.push([url, options.method, JSON.parse(options.body)]);
      return new Response(null, { status: requests.length === 1 ? 503 : 202 });
    },
    sleep: async () => {},
  });
  const expected = ['https://api.indexnow.org/indexnow', 'POST', { host: 'msubhan.me', key, keyLocation, urlList: urls }];
  assert.deepEqual(requests, [expected, expected]);
});

test('IndexNow makes a permanent submission error visible', async () => {
  await assert.rejects(submitUrls({
    origin, key, keyLocation, urls: [home],
    request: async () => new Response(null, { status: 403 }),
  }), /HTTP 403/);
});
