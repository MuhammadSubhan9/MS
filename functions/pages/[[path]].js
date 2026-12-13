import data from '../../content/site.json' with { type: 'json' };
import { isStudioPage } from '../../public/studio-config.js';
import { escape } from '../../scripts/components.mjs';
import { renderPage } from '../../scripts/layout.mjs';
import { reorderStudioSections, studioSectionStart } from '../../scripts/studio-markup.mjs';
import { liveStudioPage, missingStudioSchema } from '../../scripts/studio-storage.mjs';
import { logStorageFailure } from '../../scripts/storage-errors.mjs';

const navigation = [
  ['/', 'Home'], ['/about/', 'About'], ['/journey/', 'Journey'], ['/work/', 'Experiences'],
  ['/insights/', 'Insights'], ['/writing/', 'Writing'], ['/contact/', 'Contact'],
].map(([path, label]) => ({ path, label }));
const noCache = { 'Cache-Control': 'no-store' };

export async function onRequest({ request, env, next }) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...noCache, Allow: 'GET, HEAD' } });
  const url = new URL(request.url);
  const path = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/';
  if (!isStudioPage(path)) return next();
  const preview = url.searchParams.get('studio-preview') === '1';
  let content;
  try {
    content = preview ? { title: 'New page', intro: '' } : env.NOW_DB && await liveStudioPage(env.NOW_DB, path);
  } catch (error) {
    if (!missingStudioSchema(error)) {
      logStorageFailure('Studio page unavailable', error, request);
      return new Response('This page is temporarily unavailable.', { status: 503, headers: noCache });
    }
  }
  if (!content) return new Response(request.method === 'HEAD' ? null : 'Page not found.', {
    status: 404, headers: { ...noCache, 'X-Robots-Tag': 'noindex' },
  });
  if (url.pathname !== path) {
    url.pathname = path;
    return new Response(null, { status: 308, headers: { ...noCache, Location: url.href } });
  }

  const body = reorderStudioSections(`<header class="studio-created-heading">
    <h1 id="studio-created-title">${escape(content.title)}</h1>
    <p class="lead" id="studio-created-intro"${content.intro ? '' : ' hidden'}>${escape(content.intro)}</p>
  </header>${studioSectionStart}`, {}, content.order, content.blocks);
  const page = { path, label: content.title, description: content.intro || content.title, body };
  const html = renderPage({
    data: { ...data, now: !preview }, page, navigation, origin: data.seo.origin, ready: !preview,
  });
  return new Response(request.method === 'HEAD' ? null : html, {
    headers: { ...noCache, 'Content-Type': 'text/html; charset=utf-8' },
  });
}
