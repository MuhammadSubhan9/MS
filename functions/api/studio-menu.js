import { logStorageFailure } from '../../scripts/storage-errors.mjs';
import { liveStudioMenu, missingStudioSchema } from '../../scripts/studio-storage.mjs';

export async function onRequestGet({ request, env }) {
  let pages = [];
  if (env.NOW_DB) {
    try { pages = await liveStudioMenu(env.NOW_DB); }
    catch (error) {
      if (!missingStudioSchema(error)) logStorageFailure('Studio menu unavailable', error, request);
    }
  }
  return Response.json({ pages }, { headers: { 'Cache-Control': 'no-store' } });
}
