const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' });
const day = (now, offset = 0) => dayFormat.format(new Date(now.getTime() - offset * 86_400_000));

export async function insightViewIndex(request, env) {
  const url = new URL(request.url);
  const response = await env.ASSETS.fetch(new URL('/insight-view-index.json', url.origin));
  if (!response.ok) throw new Error('Article view index unavailable');
  const index = await response.json();
  return index.origin === url.origin ? index.articles : null;
}

// Page opens and download clicks share the original per-path counter.
export const bookDownloadCounters = ['PDF', 'EPUB'].map(title => ({
  path: 'novel-download:' + title.toLowerCase(), title,
}));

export async function recordDailyCount(db, path, now = new Date()) {
  await db.prepare(`
    INSERT INTO article_views_daily(path, day) VALUES (?, ?)
    ON CONFLICT(path, day) DO UPDATE SET views = views + 1
  `).bind(path, day(now)).run();
}

export async function dailyCountReport(db, entries, now = new Date()) {
  const { results } = await db.prepare(`
    SELECT path, SUM(views) AS total,
      SUM(CASE WHEN day >= ? THEN views ELSE 0 END) AS week,
      SUM(CASE WHEN day >= ? THEN views ELSE 0 END) AS month
    FROM article_views_daily GROUP BY path
  `).bind(day(now, 6), day(now, 29)).all();
  const counts = new Map(results.map(({ path, ...row }) => [path, row]));
  return entries.map(({ path, title }) => ({ path, title, ...(counts.get(path) ?? { total: 0, week: 0, month: 0 }) }))
    .sort((a, b) => b.total - a.total || a.title.localeCompare(b.title, 'en'));
}
