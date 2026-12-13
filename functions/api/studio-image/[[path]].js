import { ownerSessionIsActive } from '../now.js';
import { studioImageId, studioImageLimit } from '../../../public/studio-config.js';
import { logStorageFailure } from '../../../scripts/storage-errors.mjs';
import { missingStudioSchema } from '../../../scripts/studio-storage.mjs';

const headers = { 'Cache-Control': 'no-store' };

async function readImage(request) {
  if (!request.body || Number(request.headers.get('Content-Length')) > studioImageLimit) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > studioImageLimit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  if (length < 20 || String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF' ||
      String.fromCharCode(...bytes.slice(8, 12)) !== 'WEBP' ||
      new DataView(bytes.buffer).getUint32(4, true) !== length - 8) return null;
  return bytes.buffer;
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const db = env.NOW_DB;
  const id = url.pathname.slice('/api/studio-image/'.length);
  const base = ['/api/studio-image', '/api/studio-image/'].includes(url.pathname);
  if (!db) return new Response(null, { status: 404, headers });
  try {
    if (request.method === 'POST' && base) {
      if (request.headers.get('Origin') !== url.origin) return Response.json({ error: 'Upload from Studio.' }, { status: 403, headers });
      if (!await ownerSessionIsActive(request, env)) return Response.json({ error: 'Unlock Studio to upload an image.' }, { status: 401, headers });
      if (request.headers.get('Content-Type') !== 'image/webp') return Response.json({ error: 'Choose an image file to upload.' }, { status: 415, headers });
      const bytes = await readImage(request);
      if (!bytes) return Response.json({ error: 'The image could not be prepared within the upload limit.' }, { status: 400, headers });
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      await db.prepare('INSERT INTO studio_images (id, bytes) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(key, bytes).run();
      return Response.json({ id: key }, { headers });
    }
    if (!['GET', 'HEAD'].includes(request.method) || !studioImageId.test(id) || base) return new Response(null, { status: 404, headers });
    const publicImage = await db.prepare(`SELECT i.bytes FROM studio_images i WHERE i.id = ? AND EXISTS (
      SELECT 1 FROM studio_state s JOIN studio_releases r ON r.id = s.live_id, json_tree(r.snapshot) j
      WHERE s.id = 1 AND j.key = 'id' AND j.value = i.id)`).bind(id).first();
    const image = publicImage || (await ownerSessionIsActive(request, env)
      ? await db.prepare('SELECT bytes FROM studio_images WHERE id = ?').bind(id).first() : null);
    if (!image) return new Response(null, { status: 404, headers });
    const bytes = new Uint8Array(image.bytes);
    return new Response(request.method === 'HEAD' ? null : bytes, {
      headers: { ...headers, 'Content-Type': 'image/webp', 'Content-Length': String(bytes.byteLength) },
    });
  } catch (error) {
    if (missingStudioSchema(error)) return new Response(null, { status: 404, headers });
    logStorageFailure('Studio image unavailable', error, request);
    return Response.json({ error: 'Studio images are temporarily unavailable.' }, { status: 503, headers });
  }
}
