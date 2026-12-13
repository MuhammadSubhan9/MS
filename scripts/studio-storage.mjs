import { studioImageId, studioPages, studioTextLimit } from '../public/studio-config.js';

const schema = [
  'CREATE TABLE IF NOT EXISTS studio_releases (id INTEGER PRIMARY KEY, snapshot TEXT NOT NULL, published_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS studio_state (id INTEGER PRIMARY KEY CHECK(id = 1), revision INTEGER NOT NULL, draft TEXT NOT NULL, live_id INTEGER REFERENCES studio_releases(id))',
  'CREATE TABLE IF NOT EXISTS studio_images (id TEXT PRIMARY KEY, bytes BLOB NOT NULL)',
  "INSERT INTO studio_state (id, revision, draft) VALUES (1, 0, '{}') ON CONFLICT DO NOTHING",
];

function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

export function validStudioDraft(draft) {
  if (!record(draft)) return false;
  for (const [path, page] of Object.entries(draft)) {
    if (!Object.hasOwn(studioPages, path) || !record(page)) return false;
    const config = studioPages[path];
    if (Object.keys(page).some(key => !['text', 'images', 'order'].includes(key))) return false;
    if (page.text !== undefined && (!record(page.text) || Object.entries(page.text).some(([key, value]) =>
      !Object.hasOwn(config.text, key) || typeof value !== 'string' || !value.trim() || value.length > studioTextLimit))) return false;
    if (page.images !== undefined && (!record(page.images) || Object.entries(page.images).some(([key, value]) =>
      !Object.hasOwn(config.images, key) || !record(value) || typeof value.id !== 'string' || !studioImageId.test(value.id) ||
      typeof value.alt !== 'string' || value.alt.length > 300 || (!value.alt.trim() && config.images[key][2] !== 'decorative') ||
      ![value.width, value.height].every(size => Number.isInteger(size) && size > 0 && size <= 1800)))) return false;
    if (page.order !== undefined && (!Array.isArray(page.order) || new Set(page.order).size !== page.order.length ||
      page.order.some(key => typeof key !== 'string' || !Object.hasOwn(config.sections, key)))) return false;
  }
  return true;
}

export async function initializeStudio(db) {
  await db.batch(schema.map(sql => db.prepare(sql)));
}

export function missingStudioSchema(error) {
  return /no such table: (?:main\.)?studio_(?:state|releases|images)\b/i.test(error?.message ?? '');
}

export async function studioState(db) {
  const [state, releases] = await db.batch([
    db.prepare(`SELECT s.revision, s.draft, s.live_id, s.draft != COALESCE(r.snapshot, '{}') AS unpublished
      FROM studio_state s LEFT JOIN studio_releases r ON r.id = s.live_id WHERE s.id = 1`),
    db.prepare('SELECT id, published_at AS publishedAt FROM studio_releases ORDER BY id DESC'),
  ]);
  const row = state.results[0];
  return {
    revision: row.revision, draft: JSON.parse(row.draft), liveId: row.live_id,
    unpublished: Boolean(row.unpublished), history: releases.results,
  };
}

export async function liveStudioPage(db, path) {
  const row = await db.prepare(`SELECT json_extract(r.snapshot, ?) AS page FROM studio_state s
    JOIN studio_releases r ON r.id = s.live_id WHERE s.id = 1`).bind('$.' + JSON.stringify(path)).first();
  return row?.page ? JSON.parse(row.page) : null;
}

export async function saveStudioDraft(db, revision, draft, publish) {
  const refs = [...new Set(Object.values(draft).flatMap(page => Object.values(page.images || {}).map(image => image.id)))];
  if (refs.length) {
    const { results } = await db.prepare('SELECT id FROM studio_images WHERE id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(refs)).all();
    if (results.length !== refs.length) return { error: 'An image in this draft needs to be uploaded again.', status: 400 };
  }
  const serialized = JSON.stringify(draft);
  const next = revision + 1;
  if (publish) {
    const [, update] = await db.batch([
      db.prepare(`INSERT INTO studio_releases (id, snapshot, published_at)
        SELECT ?, ?, ? FROM studio_state WHERE id = 1 AND revision = ?`)
        .bind(next, serialized, new Date().toISOString(), revision),
      db.prepare('UPDATE studio_state SET revision = ?, draft = ?, live_id = ? WHERE id = 1 AND revision = ?')
        .bind(next, serialized, next, revision),
    ]);
    return { changed: update.meta.changes === 1 };
  }
  const result = await db.prepare('UPDATE studio_state SET revision = ?, draft = ? WHERE id = 1 AND revision = ?')
    .bind(next, serialized, revision).run();
  return { changed: result.meta.changes === 1 };
}
