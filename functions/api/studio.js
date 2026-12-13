import { ownerSessionIsActive } from './now.js';
import { readSubscriptionBody } from '../../scripts/subscriptions.mjs';
import { logStorageFailure } from '../../scripts/storage-errors.mjs';
import { initializeStudio, missingStudioSchema, saveStudioDraft, studioState, validStudioDraft } from '../../scripts/studio-storage.mjs';

function json(payload, status = 200) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function onRequest({ request, env }) {
  const method = request.method;
  const url = new URL(request.url);
  if (!['GET', 'PUT', 'POST'].includes(method)) return json({ error: 'Method not allowed.' }, 405);
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) return json({ error: 'Open Studio from your portfolio.' }, 403);
  try {
    if (!await ownerSessionIsActive(request, env)) return json({ error: 'Unlock Studio with your publishing code.' }, 401);
    const db = env.NOW_DB;
    if (method === 'GET') {
      const version = url.searchParams.get('version');
      if (version !== null) {
        if (!/^\d{1,15}$/.test(version)) return json({ error: 'Invalid version.' }, 400);
        const row = await db.prepare('SELECT snapshot FROM studio_releases WHERE id = ?').bind(Number(version)).first();
        return row ? json({ draft: JSON.parse(row.snapshot) }) : json({ error: 'Version could not be found.' }, 404);
      }
      try { return json(await studioState(db)); }
      catch (error) {
        if (!missingStudioSchema(error)) throw error;
        await initializeStudio(db);
        return json(await studioState(db));
      }
    }
    const body = await readSubscriptionBody(request, 512 * 1024);
    if (body.error) return json({ error: 'The draft could not be read or is too large.' }, body.status);
    const { revision, draft } = body.fields;
    if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER || !validStudioDraft(draft)) {
      return json({ error: 'Check the draft fields and try again.' }, 400);
    }
    const result = await saveStudioDraft(db, revision, draft, method === 'POST');
    if (result.error) return json({ error: result.error }, result.status);
    if (!result.changed) return json({ error: 'Studio changed in another tab. Reload Studio before saving again.' }, 409);
    const latest = await studioState(db);
    if (latest.revision !== revision + 1) {
      return json({ error: 'Your changes were saved before a newer update. Reload Studio to review the latest revision.' }, 409);
    }
    return json(latest);
  } catch (error) {
    logStorageFailure('Portfolio studio unavailable', error, request);
    return json({ error: 'Studio is temporarily unavailable. Your open edits are still here.' }, 503);
  }
}
