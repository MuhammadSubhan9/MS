import { studioImageUrl, studioPages } from '../public/studio-config.js';
import { escape } from './components.mjs';
import { reorderStudioSections } from './studio-markup.mjs';
import { liveStudioPage, missingStudioSchema } from './studio-storage.mjs';
import { logStorageFailure } from './storage-errors.mjs';

const previewScripts = [
  '/intro.js', '/clarity.js', '/google-analytics.js', '/simple-analytics.js',
  '/now-editor.js', '/commands.js', '/contact.js', '/contact-card.js',
];

export function studioPreviewRewriter(rewriter) {
  for (const src of previewScripts) rewriter.on(`script[src^="${src}"]`, { element: element => element.remove() });
  return rewriter;
}

export async function studioPageResponse({ request, env = {}, next }, path, preview) {
  let patch;
  if (!preview && env.NOW_DB) {
    try { patch = await liveStudioPage(env.NOW_DB, path); }
    catch (error) {
      if (!missingStudioSchema(error)) logStorageFailure('Published Studio page unavailable', error, request);
    }
  }
  const hasChanges = patch && (Object.keys(patch.text || {}).length ||
    Object.keys(patch.images || {}).length || patch.order?.length || patch.blocks?.length);
  if (!hasChanges && !preview) return next();

  const sourceHeaders = new Headers(request.headers);
  for (const name of ['If-None-Match', 'If-Modified-Since', 'Range', 'If-Range']) sourceHeaders.delete(name);
  const response = await next(new Request(request, { headers: sourceHeaders }));
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/html')) return response;
  const headers = new Headers(response.headers);
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag', 'Last-Modified']) headers.delete(name);
  headers.set('Cache-Control', 'no-store');
  if (request.method === 'HEAD') return new Response(null, { status: response.status, headers });
  const config = studioPages[path];
  const html = await response.text();
  const body = reorderStudioSections(html, config.sections, patch?.order, patch?.blocks);
  const rewriter = new HTMLRewriter();
  if (preview || patch?.blocks?.length) {
    rewriter.on('head', { element: head => head.append('<link rel="stylesheet" href="/studio-section.css?v=2">', { html: true }) });
  }
  if (preview) studioPreviewRewriter(rewriter);
  for (const [id, value] of Object.entries(patch?.text || {})) {
    const field = config.text[id];
    if (!field) continue;
    const paragraphs = field[2] === 'paragraphs';
    const content = paragraphs ? value.split(/\n\s*\n/).map(line => `<p>${escape(line)}</p>`).join('') : value;
    rewriter.on(field[1], { element: element => element.setInnerContent(content, { html: paragraphs }) });
  }
  for (const [id, image] of Object.entries(patch?.images || {})) {
    const field = config.images[id];
    if (!field) continue;
    rewriter.on(field[1], { element: element => {
      for (const [name, value] of Object.entries({ src: studioImageUrl(image.id), alt: image.alt, width: image.width, height: image.height })) {
        element.setAttribute(name, String(value));
      }
      element.removeAttribute('srcset').removeAttribute('sizes');
    } });
    if (field[2] === 'decorative') rewriter.on(field[1].replace(/ img$/, ' source'), { element: element => element.remove() });
  }
  return rewriter.transform(new Response(body, { status: response.status, headers }));
}
