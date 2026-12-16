const commands = [
  ['studio', 'Open Studio', 'edit page'],
  ['edit now', 'Edit the homepage Now note', 'clg upd'],
  ['preview now', 'Preview the Now draft', ''],
  ['now status', 'Check the live Now revision', ''],
  ['insights views', 'View article opens', ''],
  ['novel downloads', 'View book download clicks', ''],
  ['novel signups', 'View book signup totals', ''],
  ['lock tools', 'Lock the owner tools', ''],
];

export const ownerModeMarker = '<meta name="portfolio-owner-mode" content="enabled">';
export const ownerModePolicy = "default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'";

export const commandAssets = `<link rel="stylesheet" href="/commands.css?v=command-list">
  <script src="/commands.js?v=command-list" defer></script>`;

export const commandPalette = `<dialog class="command-palette" aria-labelledby="command-title" data-clarity-mask="true">
    <div class="command-form">
      <div class="command-heading">
        <h2 id="command-title">Commands</h2>
        <button type="button" data-close-commands>Close</button>
      </div>
      <form class="command-pane" data-command-unlock hidden>
        <label for="command-code">Publishing code</label>
        <input id="command-code" type="password" required maxlength="128" autocomplete="current-password">
        <button type="submit" class="command-submit">Unlock commands</button>
      </form>
      <form class="command-pane" data-command-run hidden>
        <label class="command-label" for="command-input">Search commands</label>
        <input id="command-input" type="search" placeholder="Search or type a command…" autocomplete="off" autocapitalize="none" spellcheck="false">
        <ul class="command-list" aria-label="Available commands">
          ${commands.map(([name, label, alias]) => `<li><button type="button" data-command="${name}" data-command-alias="${alias}">
            <span>${label}</span><code>${name}${alias ? ' / ' + alias : ''}</code>
          </button></li>`).join('')}
        </ul>
      </form>
      <p class="command-feedback" role="status"></p>
      <section class="command-views" aria-labelledby="command-views-title" hidden>
        <h3 id="command-views-title">Article opens</h3>
        <div class="command-views-scroll" role="region" aria-labelledby="command-views-title" tabindex="0">
          <table aria-labelledby="command-views-title">
            <thead><tr><th scope="col">Article</th><th scope="col">7 days</th><th scope="col">30 days</th><th scope="col">All time</th></tr></thead>
            <tbody></tbody>
          </table>
        </div>
      </section>
    </div>
  </dialog>`;
