import { insightViewIndex, recordArticleView } from '../../scripts/article-views.mjs';
import { logStorageFailure } from '../../scripts/storage-errors.mjs';
import { readSubscriptionBody } from '../../scripts/subscriptions.mjs';

const reply = status => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  const site = request.headers.get('Sec-Fetch-Site');
  if (request.headers.get('Origin') !== origin || (site && site !== 'same-origin')) return reply(403);
  if (request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1' ||
      request.cf?.botManagement?.verifiedBot) return reply(204);
  const body = await readSubscriptionBody(request, 512);
  if (body.error) return reply(body.status);
  const path = body.fields.path;
  if (typeof path !== 'string' || !/^\/insights\/(?:[a-z0-9-]+\/){1,2}$/.test(path)) return reply(400);
  try {
    const articles = await insightViewIndex(request, env);
    if (!articles?.some(article => article.path === path)) return reply(404);
    await recordArticleView(env.NOW_DB, path);
    return reply(204);
  } catch (error) {
    logStorageFailure('Article view unavailable', error, request);
    return reply(503);
  }
}

export function onRequest() {
  return reply(405);
}
