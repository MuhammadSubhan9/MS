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
  const form = palette.querySelector('[data-command-run]');
  const unlockForm = palette.querySelector('[data-command-unlock]');
  const code = unlockForm.querySelector('#command-code');
  const unlockButton = unlockForm.querySelector('button');
  const input = form.querySelector('#command-input');
  const choices = [...form.querySelectorAll('[data-command]')];
  const pageUrl = new URL(location.href);
  const protectedPage = Boolean(document.querySelector('meta[name="portfolio-owner-mode"]'));
  const feedback = palette.querySelector('.command-feedback');
  const views = palette.querySelector('.command-views');
  const viewTitle = views.querySelector('h3');
  const firstColumn = views.querySelector('thead th');
  const viewRows = views.querySelector('tbody');
  const countFormat = new Intl.NumberFormat('en');
  const destinations = new Map([
    ['studio', '/studio/?page=' + encodeURIComponent(location.pathname)],
    ['edit now', '/?owner=1#edit'],
    ['preview now', '/?owner=1#preview-now'],
  ]);

  function openUnlock(message = '') {
    if (!protectedPage) {
      const destination = new URL(location.href);
      if (destination.searchParams.get('owner') === '1') destination.pathname = '/';
      destination.searchParams.set('owner', '1');
      destination.searchParams.set('tools', 'open');
      location.assign(destination.href);
      return;
    }
    form.hidden = true;
    unlockForm.hidden = false;
    clearViews();
    feedback.textContent = message;
    if (!palette.open) palette.showModal();
    code.focus();
  }

  function filterCommands() {
    const search = input.value.trim().toLowerCase().replace(/\s+/g, ' ');
    for (const button of choices) {
      button.closest('li').hidden = !button.textContent.toLowerCase().includes(search);
    }
  }

  function lock() {
    rememberCommandExpiry(0);
    palette.close();
    dispatchEvent(new Event('portfolio-tools-locked'));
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
    if (!(readCommandExpiry() > Date.now())) {
      openUnlock();
      return;
    }
    form.reset();
    filterCommands();
    unlockForm.hidden = true;
    form.hidden = false;
    feedback.textContent = '';
    clearViews();
    if (!palette.open) palette.showModal();
    input.focus();
  }

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.isComposing ||
        event.ctrlKey === event.metaKey || event.altKey || event.shiftKey ||
        (event.code !== 'KeyK' && event.key.toLowerCase() !== 'k')) return;
    event.preventDefault();
    if (!palette.open) open();
  });

  unlockForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!protectedPage || unlockButton.disabled) return;
    unlockButton.disabled = true;
    feedback.textContent = 'Unlocking…';
    try {
      const response = await fetch('/api/now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + code.value.trim() },
        body: JSON.stringify({ command: 'unlock' }),
        signal: AbortSignal.timeout(10000),
      });
      const result = await response.json();
      if (!response.ok || !(result.expiresAt > Date.now())) {
        if (palette.open) feedback.textContent = result.error || 'Commands could not be unlocked.';
        return;
      }
      rememberCommandExpiry(result.expiresAt);
      code.value = '';
      if (palette.open) open();
      dispatchEvent(new Event('portfolio-tools-unlocked'));
    } catch {
      if (palette.open) feedback.textContent = 'Commands could not be unlocked. Try again in a moment.';
    } finally {
      unlockButton.disabled = false;
    }
  });

  if (pageUrl.searchParams.get('tools') === 'open' && protectedPage) {
    pageUrl.searchParams.delete('tools');
    history.replaceState(history.state, '', pageUrl);
    addEventListener('pageshow', open, { once: true });
  }

  for (const button of choices) {
    button.addEventListener('click', () => {
      input.value = button.dataset.command;
      form.requestSubmit();
    });
  }

  input.addEventListener('input', () => {
    filterCommands();
    feedback.textContent = '';
    clearViews();
  });
  palette.addEventListener('close', () => {
    code.value = '';
    feedback.textContent = '';
    clearViews();
  });
  for (const button of document.querySelectorAll('[data-owner-report]')) {
    button.addEventListener('click', () => {
      const editor = button.closest('dialog');
      if (readCommandExpiry() <= Date.now()) {
        editor.close();
        openUnlock('Unlock commands to see reports.');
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
      openUnlock();
      return;
    }
    const search = input.value.trim().toLowerCase().replace(/\s+/g, ' ');
    const exact = choices.find(button => button.dataset.command === search || (search && button.dataset.commandAlias === search));
    const visible = choices.filter(button => !button.closest('li').hidden);
    const command = exact?.dataset.command ?? (visible.length === 1 ? visible[0].dataset.command : '');
    if (!command) {
      feedback.textContent = 'Choose a command from the list.';
      return;
    }
    if (destinations.has(command)) {
      palette.close();
      if (command !== 'studio' || location.pathname !== '/studio/') location.assign(destinations.get(command));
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
      if (response.status === 401 && readCommandExpiry() === expiry) {
        rememberCommandExpiry(0);
        openUnlock('Your session expired. Unlock commands again.');
        return;
      }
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
