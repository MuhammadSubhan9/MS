import { bookDownloadCounters, recordDailyCount } from '../../../scripts/article-views.mjs';
import { logStorageFailure } from '../../../scripts/storage-errors.mjs';
import { readSubscriptionBody } from '../../../scripts/subscriptions.mjs';

const reply = status => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  const site = request.headers.get('Sec-Fetch-Site');
  if (request.headers.get('Origin') !== origin || (site && site !== 'same-origin')) return reply(403);
  if (request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1' ||
      request.cf?.botManagement?.verifiedBot) return reply(204);

  const body = await readSubscriptionBody(request, 128);
  if (body.error) return reply(body.status);
  const counter = bookDownloadCounters.find(({ title }) => title.toLowerCase() === body.fields.format);
  if (!counter) return reply(400);

  try {
    await recordDailyCount(env.NOW_DB, counter.path);
    return reply(204);
  } catch (error) {
    logStorageFailure('Book download counter unavailable', error, request);
    return reply(503);
  }
}

export function onRequest() {
  return reply(405);
}
