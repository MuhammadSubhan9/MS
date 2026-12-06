import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const manifestPath = '/indexnow-manifest.json';
const endpoint = 'https://api.indexnow.org/indexnow';

function parseManifest(text, origin) {
  const manifest = JSON.parse(text);
  if (!manifest || Array.isArray(manifest) || typeof manifest !== 'object') {
    throw new Error('IndexNow manifest must be an object');
  }
  for (const [url, digest] of Object.entries(manifest)) {
    const parsed = new URL(url);
    if (parsed.origin !== origin || parsed.href !== url || parsed.search || parsed.hash ||
        parsed.username || parsed.password || !/^[0-9a-f]{64}$/.test(digest)) {
      throw new Error(`Invalid IndexNow manifest entry: ${url}`);
    }
  }
  return manifest;
}

export function changedUrls(previous, current) {
  return [...new Set([...Object.keys(previous), ...Object.keys(current)])]
    .filter(url => previous[url] !== current[url]).sort();
}

export async function waitForProduction({ origin, key, current, sha, request,
  deadline = Date.now() + 8 * 60_000, sleep = pause }) {
  const manifestUrl = new URL(manifestPath, origin);
  manifestUrl.searchParams.set('release', sha);
  const keyLocation = new URL(`/${key}.txt`, origin).href;
  const options = { cache: 'no-store', redirect: 'manual' };
  let reason;
  do {
    try {
      const manifestResponse = await request(manifestUrl.href, options);
      if (manifestResponse.status !== 200) {
        reason = `production manifest HTTP ${manifestResponse.status}`;
      } else if (changedUrls(parseManifest(await manifestResponse.text(), origin), current).length) {
        reason = 'production is still serving a different page manifest';
      } else {
        const keyResponse = await request(keyLocation, options);
        if (keyResponse.status === 200 && await keyResponse.text() === key) return keyLocation;
        reason = `verification key missing or different (HTTP ${keyResponse.status})`;
      }
    } catch (error) {
      reason = error.message;
    }
    if (Date.now() >= deadline) break;
    await sleep(10_000);
  } while (Date.now() < deadline);
  throw new Error(`Cloudflare Pages did not serve this release before the deadline: ${reason}`);
}

export async function submitUrls({ origin, key, keyLocation, urls, request, sleep = pause }) {
  for (let offset = 0; offset < urls.length; offset += 10_000) {
    const urlList = urls.slice(offset, offset + 10_000);
    const options = {
      method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: new URL(origin).hostname, key, keyLocation, urlList }),
    };
    for (let attempt = 0; ; attempt++) {
      const response = await request(endpoint, options).catch(error => {
        if (attempt === 2) throw error;
        return null;
      });
      if (response?.status === 200 || response?.status === 202) {
        console.log(`IndexNow accepted ${urlList.length} URL(s), HTTP ${response.status}.`);
        break;
      }
      if (response && (attempt === 2 || response.status !== 429 && response.status < 500)) {
        throw new Error(`IndexNow rejected the submission (HTTP ${response.status}).`);
      }
      const retryAfter = response?.headers.get('Retry-After');
      const wait = Number(retryAfter) * 1000 || Date.parse(retryAfter) - Date.now() || 5000 * (attempt + 1);
      await sleep(Math.max(1000, Math.min(wait, 30_000)));
    }
  }
}

async function previousAnnouncement({ repository, token, runId, sha, origin, request }) {
  const historyUrl = `https://api.github.com/repos/${repository}/actions/workflows/indexnow.yml/runs?branch=main&status=success&per_page=10`;
  const response = await request(historyUrl, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
  if (!response.ok) throw new Error(`Cannot read prior IndexNow runs (GitHub HTTP ${response.status}).`);
  const { workflow_runs: runs } = await response.json();
  const last = runs.find(run => String(run.id) !== runId);
  if (!last) return {};
  if (!/^[0-9a-f]{40}$/.test(last.head_sha)) throw new Error('Invalid previous IndexNow commit');
  execFileSync('git', ['merge-base', '--is-ancestor', last.head_sha, sha]);
  const manifest = execFileSync('git', ['show', `${last.head_sha}:dist${manifestPath}`], { encoding: 'utf8' });
  return parseManifest(manifest, origin);
}

async function main() {
  const { GITHUB_REPOSITORY: repository, GITHUB_TOKEN: token, GITHUB_RUN_ID: runId, GITHUB_SHA: sha } = process.env;
  if (!repository || !token || !runId || !/^[0-9a-f]{40}$/.test(sha || '')) {
    throw new Error('Run this command using the GitHub Actions IndexNow workflow.');
  }
  const { seo: { origin, indexNowKey: key } } = JSON.parse(await readFile('content/site.json', 'utf8'));
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key || '')) throw new Error('Missing or invalid IndexNow verification key');
  const current = parseManifest(await readFile('dist' + manifestPath, 'utf8'), origin);
  const request = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(15_000) });
  const previous = await previousAnnouncement({ repository, token, runId, sha, origin, request });
  console.log('Waiting for the expected manifest and verification key on the production domain.');
  const keyLocation = await waitForProduction({ origin, key, current, sha, request });
  const urls = changedUrls(previous, current);
  if (!urls.length) {
    console.log('No indexable URLs changed.');
    return;
  }
  for (const url of urls) console.log(Object.hasOwn(current, url) ? `New or updated: ${url}` : `Removed: ${url}`);
  await submitUrls({ origin, key, keyLocation, urls, request });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
