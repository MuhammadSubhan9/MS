import { logStorageFailure } from '../scripts/storage-errors.mjs';
import { nowEnd, nowStart, nowPreviewEnd, nowPreviewStart, renderNowContent, renderNowPreview } from '../scripts/now.mjs';

function replaceNowMarkup(html, start, end, replacement) {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from + start.length);
  return from >= 0 && to > from
    ? html.slice(0, from) + replacement + html.slice(to + end.length)
    : html;
}

async function readNow(request, env) {
  if (!env.NOW_DB) return null;
  try {
    const current = await env.NOW_DB.prepare('SELECT revision, date, text FROM now_page WHERE id = 1').first();
    return current ? { current, unavailable: false } : null;
  } catch (error) {
    logStorageFailure('Now database read failed', error, request);
    return { current: null, unavailable: true };
  }
}

function requestWithoutAssetValidators(request) {
  // The underlying asset stays the same even when the published text changes.
  const headers = new Headers(request.headers);
  for (const name of ['If-None-Match', 'If-Modified-Since', 'Range', 'If-Range']) headers.delete(name);
  return new Request(request, { headers });
}

function liveHtmlHeaders(response) {
  const headers = new Headers(response.headers);
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag', 'Last-Modified']) headers.delete(name);
  headers.set('Cache-Control', 'no-store');
  return headers;
}

function isSuccessfulHtml(response) {
  return response.ok && response.headers.get('Content-Type')?.startsWith('text/html');
}

export async function onRequestGet({ request, env, next }) {
  const now = await readNow(request, env);
  if (!now) return next();
  const { current, unavailable } = now;
  const response = await next(requestWithoutAssetValidators(request));
  if (!isSuccessfulHtml(response)) return response;
  const html = await response.text();
  const content = unavailable
    ? '<section id="now" class="home-section container"><h2>Now</h2><p>The latest update is temporarily unavailable.</p></section>'
    : renderNowContent(current);
  const body = replaceNowMarkup(
    replaceNowMarkup(html, nowStart, nowEnd, content),
    nowPreviewStart, nowPreviewEnd, unavailable ? '' : renderNowPreview(current),
  );
  return new Response(body, { status: response.status, headers: liveHtmlHeaders(response) });
}

export async function onRequestHead({ request, env, next }) {
  const now = await readNow(request, env);
  // Keep the original HEAD method when passing through to Pages' asset server.
  const response = await (now ? next(requestWithoutAssetValidators(request)) : next());
  const headers = now && isSuccessfulHtml(response) ? liveHtmlHeaders(response) : response.headers;
  return new Response(null, { status: response.status, statusText: response.statusText, headers });
}
