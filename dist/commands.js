const palette = document.querySelector('#command-title')?.closest('dialog');
const commandSessionKey = 'portfolio-tools-expires';
let tabCommandExpiry = 0;

function readCommandExpiry() {
  try {
    const saved = localStorage.getItem(commandSessionKey);
    if (saved !== null) return Number(saved);
    const previous = sessionStorage.getItem(commandSessionKey);
    if (previous !== null) localStorage.setItem(commandSessionKey, previous);
    return Number(previous);
  } catch {
    try { return Number(sessionStorage.getItem(commandSessionKey) ?? tabCommandExpiry); }
    catch { return tabCommandExpiry; }
  }
}

function rememberCommandExpiry(expiresAt) {
  tabCommandExpiry = expiresAt;
  try { localStorage.setItem(commandSessionKey, String(expiresAt)); }
  catch {
    try { sessionStorage.setItem(commandSessionKey, String(expiresAt)); }
    catch { /* Keep the shortcut usable for this document. */ }
  }
}

if (typeof palette?.showModal === 'function') {
  const form = palette.querySelector('form');
  const input = palette.querySelector('input');
  const feedback = palette.querySelector('.command-feedback');
  const views = palette.querySelector('.command-views');
  const viewTitle = views.querySelector('h3');
  const firstColumn = views.querySelector('thead th');
  const viewRows = views.querySelector('tbody');
  const countFormat = new Intl.NumberFormat('en');
  const destinations = new Map([
    ['studio', '/studio/?page=' + encodeURIComponent(location.pathname)],
    ['edit page', '/studio/?page=' + encodeURIComponent(location.pathname)],
    ['edit now', '/?owner=1#edit'],
    ['clg upd', '/?owner=1#edit'],
    ['preview now', '/?owner=1#preview-now'],
  ]);

  function openUnlock() {
    palette.close();
    location.assign('/?owner=1#edit');
  }

  function lock() {
    rememberCommandExpiry(0);
    palette.close();
  }

  function clearViews() {
    views.hidden = true;
    viewRows.replaceChildren();
    palette.removeAttribute('data-views');
  }

  function showCounts(entries, { title, column, summary }) {
    viewTitle.textContent = title;
    firstColumn.textContent = column;
    viewRows.replaceChildren(...entries.map(entry => {
      const row = document.createElement('tr');
      const title = document.createElement('th');
      title.scope = 'row';
      title.textContent = entry.title;
      row.append(title);
      for (const count of [entry.week, entry.month, entry.total]) {
        const cell = row.insertCell();
        cell.textContent = countFormat.format(count);
      }
      return row;
    }));
    palette.setAttribute('data-views', '');
    views.hidden = false;
    feedback.textContent = summary + ' · Dates in Riyadh time';
  }

  function open() {
    form.reset();
    feedback.textContent = '';
    clearViews();
    palette.showModal();
  }

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.isComposing ||
        event.ctrlKey === event.metaKey || event.altKey || event.shiftKey ||
        (event.code !== 'KeyK' && event.key.toLowerCase() !== 'k') ||
        document.querySelector('dialog[open]')) return;
    if (!palette.contains(event.target) &&
        event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;

    const expiry = readCommandExpiry();
    if (!expiry) return;
    event.preventDefault();
    if (expiry <= Date.now()) {
      openUnlock();
      return;
    }
    open();
  });

  input.addEventListener('input', () => {
    feedback.textContent = '';
    clearViews();
  });
  palette.addEventListener('close', () => {
    feedback.textContent = '';
    clearViews();
  });
  for (const button of document.querySelectorAll('[data-owner-report]')) {
    button.addEventListener('click', () => {
      const editor = button.closest('dialog');
      if (readCommandExpiry() <= Date.now()) {
        for (const report of editor.querySelectorAll('[data-owner-report]')) report.hidden = true;
        editor.querySelector('[data-editor-status]').textContent = 'Unlock Ctrl+K again to see reports.';
        editor.querySelector('#now-editor-code').focus();
        return;
      }
      editor.close();
      open();
      input.value = button.dataset.ownerReport;
      form.requestSubmit();
    });
  }

  let running = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (running) return;
    const expiry = readCommandExpiry();
    if (!expiry || expiry <= Date.now()) {
      if (expiry) openUnlock();
      else palette.close();
      return;
    }
    const command = input.value.trim().toLowerCase().replace(/\s+/g, ' ');
    if (destinations.has(command)) {
      palette.close();
      location.assign(destinations.get(command));
      return;
    }
    if (!['novel signups', 'now status', 'lock tools', 'insights views', 'novel downloads'].includes(command)) {
      feedback.textContent = 'No command found.';
      return;
    }
    running = true;
    input.readOnly = true;
    clearViews();
    feedback.textContent = 'Checking…';
    try {
      const response = await fetch('/api/now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: command === 'lock tools' ? 'lock' : command }),
        signal: AbortSignal.timeout(10000),
      });
      const result = await response.json();
      if (command === 'lock tools' && response.ok && result.locked === true) {
        lock();
        return;
      }
      if (!palette.open) return;
      if (response.status === 401 && readCommandExpiry() === expiry) rememberCommandExpiry(Date.now());
      if (!response.ok) {
        feedback.textContent = result.error || 'The command could not run.';
      } else if (command === 'lock tools') {
        feedback.textContent = 'Locking could not be confirmed. Try again.';
      } else if (command === 'novel signups') {
        feedback.textContent = result.pending + ' awaiting confirmation · ' + result.confirmed +
          ' confirmed · ' + result.notified + ' notified';
      } else if (command === 'insights views') {
        showCounts(result.articles, {
          title: 'Article opens', column: 'Article', summary: countFormat.format(result.articles.length) + ' articles',
        });
      } else if (command === 'novel downloads') {
        const total = result.downloads.reduce((sum, format) => sum + format.total, 0);
        showCounts(result.downloads, {
          title: 'Book download clicks', column: 'Format',
          summary: countFormat.format(total) + (total === 1 ? ' click' : ' clicks'),
        });
      } else {
        feedback.textContent = result.revision
          ? 'Live revision ' + result.revision + ' · Published ' + result.date
          : 'The homepage is showing the default Now entry.';
      }
    } catch {
      if (palette.open) feedback.textContent = 'The command could not run. Try again in a moment.';
    } finally {
      input.readOnly = false;
      running = false;
    }
  });

  palette.querySelector('[data-close-commands]').addEventListener('click', () => palette.close());
}
