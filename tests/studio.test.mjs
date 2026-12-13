import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { onRequestPost as unlock } from '../functions/api/now.js';
import { onRequest as studio } from '../functions/api/studio.js';
import { onRequest as image } from '../functions/api/studio-image/[[path]].js';
import { onRequestGet as menu } from '../functions/api/studio-menu.js';
import { onRequest as customPage } from '../functions/pages/[[path]].js';
import { liveStudioPage } from '../scripts/studio-storage.mjs';
import { reorderStudioSections, studioSection, studioSectionStart } from '../scripts/studio-markup.mjs';

function binding(database) {
  const prepare = (sql, args = []) => {
    const statement = () => database.prepare(sql);
    const values = args.map(value => value instanceof ArrayBuffer ? new Uint8Array(value) : value);
    return {
      bind: (...next) => prepare(sql, next),
      first: async () => statement().get(...values),
      all: async () => ({ results: statement().all(...values) }),
      run: async () => ({ meta: statement().run(...values) }),
      sql,
    };
  };
  return {
    prepare,
    async batch(statements) {
      database.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) {
          results.push(await (/^SELECT/i.test(statement.sql) ? statement.all() : statement.run()));
        }
        database.exec('COMMIT');
        return results;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

test('Studio keeps drafts and draft images private, publishes together, checks revisions and restores a published version', async () => {
  const database = new DatabaseSync(':memory:');
  const origin = 'https://portfolio.example';
  const env = {
    NOW_DB: binding(database), NOW_EDITOR_CODE: 'studio-test-code-not-for-production',
    ASSETS: { fetch: async request => {
      assert.equal(new URL(request.url).pathname, '/studio-page-shell/');
      return new Response('<title>__STUDIO_PAGE_TITLE__</title><main><!--studio-page-body--></main>');
    } },
  };
  const headers = new Headers({ Origin: origin, 'Content-Type': 'application/json' });
  const dispatch = (handler, path, method = 'GET', payload, requestHeaders = headers) => handler({
    env,
    request: new Request(origin + path, { method, headers: requestHeaders, body: payload }),
  });
  const write = (method, revision, draft, requestHeaders = headers) =>
    dispatch(studio, '/api/studio', method, JSON.stringify({ revision, draft }), requestHeaders);
  try {
    database.exec(await readFile(new URL('../scripts/novel-subscriptions.sql', import.meta.url), 'utf8'));
    assert.equal((await dispatch(studio, '/api/studio')).status, 401);
    const anonymous = new Headers(headers);
    headers.set('Authorization', 'Bearer ' + env.NOW_EDITOR_CODE);
    const session = await dispatch(unlock, '/api/now', 'POST', JSON.stringify({ command: 'unlock' }));
    assert.equal(session.status, 200);
    headers.set('Cookie', session.headers.get('Set-Cookie').split(';')[0]);
    headers.delete('Authorization');
    assert.deepEqual(await (await dispatch(studio, '/api/studio')).json(), {
      revision: 0, draft: {}, liveId: null, unpublished: false, history: [], livePages: [],
    });

    // A small local WebP, sent exactly as the Studio canvas sends it.
    const uploadHeaders = new Headers(headers);
    uploadHeaders.set('Content-Type', 'image/webp');
    const bytes = await readFile(new URL('../public/images/portrait-384.webp', import.meta.url));
    const uploaded = await dispatch(image, '/api/studio-image', 'POST', bytes, uploadHeaders);
    assert.equal(uploaded.status, 200);
    const { id } = await uploaded.json();
    const imagePath = '/api/studio-image/' + id;
    assert.equal((await dispatch(image, imagePath, 'GET', undefined, anonymous)).status, 404);
    assert.equal((await dispatch(image, imagePath)).status, 200);

    const section = {
      id: 'studio-section-f0123456789abcde', title: 'A new section', body: 'First paragraph.\n\nSecond paragraph.',
      label: 'About me', url: '/about/', image: { id, alt: 'Portfolio photo', width: 384, height: 500 },
    };
    const draft = {
      '/': { order: [section.id, 'selected-work', 'background', 'home-contact'], text: { descriptor: 'An edited heading' }, blocks: [section] },
      '/about/': { images: { portrait: { id, alt: 'Updated portrait', width: 384, height: 500 } } },
      '/pages/visible/': { title: 'Visible page', intro: 'A page introduction.', menu: true, blocks: [section] },
      '/pages/unlisted/': { title: 'Unlisted page', intro: '', menu: false },
    };
    const saved = await (await write('PUT', 0, draft)).json();
    assert.equal(saved.revision, 1);
    assert.equal(saved.unpublished, true);
    assert.equal(await liveStudioPage(env.NOW_DB, '/'), null);
    assert.equal((await dispatch(image, imagePath, 'GET', undefined, anonymous)).status, 404);
    assert.equal((await dispatch(customPage, '/pages/visible/', 'GET', undefined, anonymous)).status, 404);
    assert.deepEqual(await (await dispatch(menu, '/api/studio-menu', 'GET', undefined, anonymous)).json(), { pages: [] });
    assert.equal((await write('POST', 0, {})).status, 409);
    assert.equal((await write('POST', 1, { '/insights/': draft['/'] })).status, 400);
    assert.equal((await write('PUT', 1, { '/': { blocks: [{ ...section, url: 'javascript:alert(1)' }] } })).status, 400);
    assert.equal((await write('PUT', 1, { '/': { blocks: [{ ...section, image: { ...section.image, id: '0'.repeat(64) } }] } })).status, 400);
    const foreign = new Headers(headers);
    foreign.set('Origin', 'https://another.example');
    assert.equal((await write('POST', 1, draft, foreign)).status, 403);

    const published = await (await write('POST', 1, draft)).json();
    assert.equal(published.liveId, 2);
    assert.equal(published.unpublished, false);
    assert.deepEqual(await liveStudioPage(env.NOW_DB, '/'), draft['/']);
    assert.deepEqual(published.livePages, ['/pages/visible/', '/pages/unlisted/']);
    assert.deepEqual(await (await dispatch(menu, '/api/studio-menu', 'GET', undefined, anonymous)).json(), {
      pages: [{ path: '/pages/visible/', title: 'Visible page' }],
    });
    const visible = await dispatch(customPage, '/pages/visible/', 'GET', undefined, anonymous);
    assert.equal(visible.status, 200);
    assert.match(await visible.text(), /<h1 id="studio-created-title">Visible page<\/h1>/);
    assert.equal((await dispatch(customPage, '/pages/unlisted/', 'GET', undefined, anonymous)).status, 200);
    const redirect = await dispatch(customPage, '/pages/visible', 'GET', undefined, anonymous);
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get('Location'), origin + '/pages/visible/');
    const imageResponse = await dispatch(image, imagePath, 'GET', undefined, anonymous);
    assert.equal(imageResponse.headers.get('Content-Type'), 'image/webp');
    assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()), bytes);
    assert.equal((await write('POST', 2, {})).status, 200);
    assert.equal((await dispatch(image, imagePath, 'GET', undefined, anonymous)).status, 404);
    assert.equal((await dispatch(customPage, '/pages/unlisted/', 'GET', undefined, anonymous)).status, 404);
    const historical = await (await dispatch(studio, '/api/studio?version=2')).json();
    assert.deepEqual(historical.draft, draft);
    assert.equal((await write('POST', 3, historical.draft)).status, 200);
    assert.equal((await dispatch(image, imagePath, 'GET', undefined, anonymous)).status, 200);
  } finally {
    database.close();
  }
});

test('Studio reorders only permitted sections and keeps surrounding markup anchored', () => {
  const html = studioSection('background', '<section>First</section>') +
    '<section>Fixed</section>' + studioSection('selected-work', '<section>Second</section>');
  const result = reorderStudioSections(html, { background: [], 'selected-work': [] }, ['selected-work']);
  assert.ok(result.indexOf('Second') < result.indexOf('Fixed'));
  assert.ok(result.indexOf('Fixed') < result.indexOf('First'));
  assert.equal(reorderStudioSections(html, {}, ['selected-work']), html);
});

test('A custom section uses the same insertion point, order, and escaped content as the Studio preview', () => {
  const block = {
    id: 'studio-section-f0123456789abcde', title: 'Research & plans', body: 'A <script> tag.\n\nAnother paragraph.',
    label: 'About me', url: '/about/',
  };
  const html = '<main>' + studioSection('background', '<section>Original</section>') + studioSectionStart + '</main>';
  const result = reorderStudioSections(html, { background: [] }, [block.id, 'background'], [block]);
  assert.ok(result.indexOf('Research &amp; plans') < result.indexOf('Original'));
  assert.match(result, /<p>A &lt;script&gt; tag\.<\/p><p>Another paragraph\.<\/p>/);
  assert.match(result, /href="\/about\/">About me/);
  assert.doesNotMatch(result, /<!--studio-insert-->/);
});
