import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { build } from './build.mjs';
import { ownerModeMarker, ownerModePolicy } from './commands.mjs';
import { readStaticExternalRedirects } from './redirects.mjs';
import { onRequestGet as studioMenu } from '../functions/api/studio-menu.js';

const compress = promisify(gzip);

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
  '.vcf': 'text/vcard; charset=utf-8',
  '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.webp': 'image/webp',
  '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
};

export function createSiteServer(output) {
  const redirects = readStaticExternalRedirects(resolve(output, '_redirects'));
  return createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      return response.end();
    }
    let url;
    let pathname;
    try {
      url = new URL(request.url, 'http://localhost');
      pathname = decodeURIComponent(url.pathname);
      if (pathname.startsWith('//') || pathname.includes('\\')) throw new Error('Invalid path');
    } catch {
      response.writeHead(400);
      return response.end('Invalid address');
    }
    if (pathname === '/api/studio-menu') {
      const result = await studioMenu({ env: {} });
      response.writeHead(result.status, Object.fromEntries(result.headers));
      return response.end(request.method === 'HEAD' ? undefined : await result.text());
    }
    try {
      const redirect = (await redirects).get(pathname);
      if (redirect) {
        response.writeHead(redirect.status, { Location: redirect.url });
        return response.end();
      }
      let file = resolve(output, '.' + (pathname === '/privacy' ? '/privacy.html' : pathname));
      if (file !== output && !file.startsWith(output + sep)) throw new Error('Invalid path');
      if ((await stat(file)).isDirectory()) {
        if (!pathname.endsWith('/')) {
          response.writeHead(308, { Location: url.pathname + '/' + url.search });
          return response.end();
        }
        file = resolve(file, 'index.html');
      }
      const canonical = await realpath(file);
      if (!canonical.startsWith((await realpath(output)) + sep)) throw new Error('Invalid path');
      let body = await readFile(canonical);
      const extension = extname(file);
      response.setHeader('Content-Type', types[extension] || 'application/octet-stream');
      response.setHeader('Cache-Control', extension === '.woff2' ? 'public, max-age=86400' : 'no-cache');
      if (extension === '.html' && url.searchParams.get('owner') === '1') {
        body = Buffer.from(body.toString('utf8').replace('</head>', ownerModeMarker + '</head>'));
        response.setHeader('Content-Security-Policy', ownerModePolicy);
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('Referrer-Policy', 'no-referrer');
        response.setHeader('X-Robots-Tag', 'noindex, nofollow');
      }
      if (['.html', '.css', '.js', '.svg', '.xml'].includes(extension)) {
        response.setHeader('Vary', 'Accept-Encoding');
        if ((request.headers['accept-encoding'] || '').split(',').some(item => /^\s*gzip\s*(?:;\s*q=(?:1(?:\.0*)?|0\.\d*[1-9]\d*))?\s*$/i.test(item))) {
          body = await compress(body);
          response.setHeader('Content-Encoding', 'gzip');
        }
      }
      response.setHeader('Content-Length', body.length);
      response.writeHead(200);
      response.end(request.method === 'HEAD' ? undefined : body);
    } catch {
      response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      const body = await readFile(`${output}/404.html`).catch(() => 'Page not found');
      response.end(request.method === 'HEAD' ? undefined : body);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output } = await build({
    preview: process.argv.includes('--preview'), insightsPreview: process.argv.includes('--preview-insights'),
  });
  createSiteServer(output).listen(4173, '127.0.0.1', () => console.log('Local site at http://127.0.0.1:4173'));
}
