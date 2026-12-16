import { isStudioPage, studioPages } from '../public/studio-config.js';
import { studioPageResponse } from '../scripts/studio-render.mjs';
import { ownerSessionIsActive } from './api/now.js';
import { ownerModeMarker, ownerModePolicy } from '../scripts/commands.mjs';

// Pages applies _headers only to static responses.
export async function onRequest(context) {
  const { next, request, env = {} } = context;
  const url = new URL(request.url);
  // Handle retired URLs before the asset cache can serve a previous release.
  const retiredSearch = url.pathname === '/search' || url.pathname.startsWith('/search/') ||
    ['/search-index.json', '/search.js', '/search-core.js', '/search.css'].includes(url.pathname);
  const studioPage = Object.hasOwn(studioPages, url.pathname) && ['GET', 'HEAD'].includes(request.method);
  const studioPreview = (studioPage || isStudioPage(url.pathname.endsWith('/') ? url.pathname : url.pathname + '/')) &&
    url.searchParams.get('studio-preview') === '1';
  const studioShell = /^\/studio\/?$/.test(url.pathname);
  const studioTemplate = url.pathname === '/studio-page-shell' || url.pathname.startsWith('/studio-page-shell/');
  let response;
  if (retiredSearch) {
    response = new Response('This page has been removed.', { status: 410, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  } else if (studioTemplate) {
    response = new Response('Page not found.', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  } else if (studioPreview && !await ownerSessionIsActive(request, env).catch(() => false)) {
    response = new Response('Unlock Studio to open this preview.', { status: 401 });
  } else {
    response = studioPage ? await studioPageResponse(context, url.pathname, studioPreview) : await next();
  }
  const headers = new Headers(response.headers);
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Content-Security-Policy', "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self' https://*.clarity.ms https://*.googletagmanager.com https://static.cloudflareinsights.com https://scripts.simpleanalyticscdn.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.clarity.ms https://c.bing.com https://*.google-analytics.com https://*.googletagmanager.com https://queue.simpleanalyticscdn.com; connect-src 'self' https://formsubmit.co https://*.clarity.ms https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://cloudflareinsights.com https://queue.simpleanalyticscdn.com; form-action 'self' https://formsubmit.co");
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Strict-Transport-Security', 'max-age=31536000');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (!headers.has('Referrer-Policy')) headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  const apiRoute = url.pathname.startsWith('/api/');
  const privateEditor = !apiRoute && url.searchParams.get('owner') === '1';
  if (privateEditor || apiRoute) {
    headers.set('Content-Security-Policy', privateEditor ? ownerModePolicy : ownerModePolicy.replace("script-src 'self'", "script-src 'none'"));
    headers.set('Cache-Control', 'no-store');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  if (studioShell || studioPreview) {
    const ancestors = studioPreview ? "'self'" : "'none'";
    const frames = studioShell ? "'self'" : "'none'";
    headers.set('X-Frame-Options', studioPreview ? 'SAMEORIGIN' : 'DENY');
    headers.set('Content-Security-Policy', `default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors ${ancestors}; frame-src ${frames}; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; connect-src 'self'; form-action 'none'`);
    headers.set('Cache-Control', 'no-store');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  const protectedHtml = (privateEditor || studioShell) && !studioPreview && response.body &&
    headers.get('Content-Type')?.startsWith('text/html');
  if (protectedHtml) {
    for (const name of ['Content-Length', 'ETag', 'Last-Modified']) headers.delete(name);
  }
  const result = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  if (!protectedHtml) return result;
  return new HTMLRewriter().on('head', {
    element(head) {
      head.append(ownerModeMarker, { html: true });
    },
  }).transform(result);
}
