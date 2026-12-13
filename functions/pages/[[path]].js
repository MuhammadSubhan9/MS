import { isStudioPage } from '../../public/studio-config.js';
import { escape } from '../../scripts/components.mjs';
import { reorderStudioSections, studioPageShell, studioSectionStart } from '../../scripts/studio-markup.mjs';
import { studioPreviewRewriter } from '../../scripts/studio-render.mjs';
import { liveStudioPage, missingStudioSchema } from '../../scripts/studio-storage.mjs';
import { logStorageFailure } from '../../scripts/storage-errors.mjs';

const noCache = { 'Cache-Control': 'no-store' };
const htmlHeaders = { ...noCache, 'Content-Type': 'text/html; charset=utf-8' };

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
  if (request.method === 'HEAD') return new Response(null, { headers: htmlHeaders });

  const body = reorderStudioSections(`<header class="studio-created-heading">
    <h1 id="studio-created-title">${escape(content.title)}</h1>
    <p class="lead" id="studio-created-intro"${content.intro ? '' : ' hidden'}>${escape(content.intro)}</p>
  </header>${studioSectionStart}`, {}, content.order, content.blocks);
  const template = await env.ASSETS.fetch(new Request(new URL(studioPageShell.asset, url)));
  if (!template.ok) return new Response('This page is temporarily unavailable.', { status: 503, headers: noCache });
  const values = {
    [studioPageShell.path]: path,
    [studioPageShell.title]: escape(content.title),
    [studioPageShell.description]: escape(content.intro || content.title),
    [studioPageShell.body]: body,
  };
  const html = (await template.text()).replace(/\/pages\/studio-template\/|__STUDIO_PAGE_(?:TITLE|DESCRIPTION)__|<!--studio-page-body-->/g, key => values[key]);
  const response = new Response(html, { headers: htmlHeaders });
  return preview ? studioPreviewRewriter(new HTMLRewriter()).transform(response) : response;
}
