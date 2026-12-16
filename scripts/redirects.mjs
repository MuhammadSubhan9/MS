import { readFile } from 'node:fs/promises';

export async function readStaticExternalRedirects(file) {
  const contents = await readFile(file, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const redirects = new Map();
  for (const line of contents.split(/\r?\n/)) {
    const [path, url, status = '302'] = line.trim().split(/\s+/);
    if (!/^\/[\w./-]+$/.test(path) || path.startsWith('//') ||
        !url?.startsWith('https://') || !['301', '302', '303', '307', '308'].includes(status) ||
        redirects.has(path)) continue;
    redirects.set(path, { url, status: Number(status) });
  }
  return redirects;
}
