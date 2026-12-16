export const commandAssets = `<link rel="stylesheet" href="/commands.css?v=article-views">
  <script src="/commands.js?v=download-counts" defer></script>`;

export const commandPalette = `<dialog class="command-palette" aria-labelledby="command-title" data-clarity-mask="true">
    <form class="command-form">
      <div class="command-heading">
        <h2 id="command-title">Commands</h2>
        <button type="button" data-close-commands>Close</button>
      </div>
      <label class="command-label" for="command-input">Type a command</label>
      <input id="command-input" type="text" placeholder="Type a command…" autocomplete="off" autocapitalize="none" spellcheck="false" autofocus>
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
    </form>
  </dialog>`;
