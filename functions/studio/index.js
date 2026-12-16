import { commandAssets, commandPalette } from '../../scripts/commands.mjs';

export function onRequestGet() {
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>Portfolio Studio</title>
  <link rel="icon" href="/favicon.svg?v=5" type="image/svg+xml">
  <link rel="stylesheet" href="/studio.css?v=3">
  ${commandAssets}
  <script src="/studio.js?v=command-list" type="module"></script>
</head>
<body>
  <header class="studio-top">
    <a href="/" class="studio-brand">Muhammad Subhan <span>Studio</span></a>
    <div id="publish-controls" class="studio-actions" hidden>
      <a href="/" id="view-live" target="_blank" rel="noopener">View live page ↗</a>
      <button id="save-draft" type="button">Save draft</button>
      <button id="review-publish" class="studio-primary" type="button">Publish</button>
    </div>
  </header>
  <section id="studio-unlock" class="studio-unlock" aria-labelledby="unlock-title">
    <h1 id="unlock-title">Portfolio Studio</h1>
    <form id="studio-unlock-form">
      <label for="studio-code">Publishing code</label>
      <input id="studio-code" type="password" required maxlength="128" autocomplete="current-password">
      <button class="studio-primary" type="submit">Unlock Studio</button>
      <p id="unlock-status" role="status">Checking your owner session…</p>
    </form>
    <noscript>Enable JavaScript to open Studio.</noscript>
  </section>
  <main id="studio-workspace" class="studio-workspace" hidden>
    <aside class="studio-rail">
      <div class="studio-page-picker">
        <label for="studio-page">Page</label>
        <select id="studio-page"></select>
        <div class="studio-page-actions">
          <button id="new-studio-page" type="button">New page</button>
          <button id="edit-studio-page" type="button" hidden>Page settings</button>
        </div>
        <p id="studio-status" role="status"></p>
      </div>
      <nav class="studio-tabs" aria-label="Studio controls">
        <button type="button" data-panel="content" aria-pressed="true">Content</button>
        <button type="button" data-panel="sections" aria-pressed="false">Sections</button>
        <button type="button" data-panel="history" aria-pressed="false">History</button>
      </nav>
      <section id="panel-content" aria-label="Page content">
        <div id="field-list" class="studio-fields"></div>
        <div id="field-editor" class="studio-field-editor" hidden>
          <div class="studio-field-head"><h2 id="field-name"></h2><button id="reset-field" type="button">Use original</button></div>
          <div id="text-editor" hidden>
            <label for="field-text">Text</label>
            <textarea id="field-text" rows="7"></textarea>
            <p id="paragraph-help">Separate paragraphs with a blank line.</p>
          </div>
          <div id="image-editor" hidden>
            <label for="field-alt">Image description</label>
            <input id="field-alt" type="text" maxlength="300">
            <label for="field-file">Replace image</label>
            <input id="field-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif">
            <p id="upload-status" role="status"></p>
          </div>
        </div>
      </section>
      <section id="panel-sections" aria-label="Section order" hidden>
        <button id="add-studio-section" class="studio-primary" type="button">Add section</button>
        <p>Drag sections to reorder or use the arrow buttons.</p>
        <ol id="section-list" class="studio-order"></ol>
        <button id="reset-order" type="button">Use original order</button>
      </section>
      <section id="panel-history" aria-label="Published versions" hidden>
        <ol id="version-list" class="studio-versions"></ol>
        <button id="base-version" type="button">Load original site as draft</button>
      </section>
    </aside>
    <section class="studio-preview" aria-label="Page preview">
      <div class="studio-preview-bar">
        <span id="preview-title">Draft preview</span>
        <div class="studio-devices" role="group" aria-label="Preview width">
          <button type="button" data-width="desktop" aria-pressed="true">Desktop</button>
          <button type="button" data-width="phone" aria-pressed="false">Phone</button>
        </div>
        <label class="studio-targets"><input id="edit-targets" type="checkbox" checked> Show edit targets</label>
      </div>
      <div id="preview-stage" class="studio-stage">
        <div id="preview-card" class="studio-preview-card">
          <iframe id="studio-frame" title="Draft page preview" sandbox="allow-same-origin allow-scripts"></iframe>
        </div>
      </div>
    </section>
  </main>
  <dialog id="studio-confirm" aria-labelledby="confirm-title">
    <form method="dialog">
      <h2 id="confirm-title"></h2>
      <p id="confirm-copy"></p>
      <div class="studio-actions">
        <button type="submit" value="cancel" autofocus>Cancel</button>
        <button id="confirm-action" class="studio-primary" type="submit" value="confirm"></button>
      </div>
    </form>
  </dialog>
  <dialog id="studio-block-dialog" aria-labelledby="studio-block-heading">
    <form id="studio-block-form">
      <div class="studio-field-head">
        <h2 id="studio-block-heading">Add section</h2>
        <button id="close-studio-block" type="button" aria-label="Close section editor">Close</button>
      </div>
      <label for="block-title">Heading</label>
      <input id="block-title" type="text" maxlength="120" required autofocus>
      <label for="block-body">Text</label>
      <textarea id="block-body" rows="5" maxlength="3500" required aria-describedby="block-body-help"></textarea>
      <p id="block-body-help">Separate paragraphs with a blank line.</p>
      <details id="block-link">
        <summary>Add a link</summary>
        <label for="block-link-label">Link text</label>
        <input id="block-link-label" type="text" maxlength="80">
        <label for="block-link-url">Link address</label>
        <input id="block-link-url" type="text" maxlength="1000" inputmode="url" placeholder="/about/ or https://…">
      </details>
      <details id="block-image">
        <summary>Add an image</summary>
        <div id="block-image-preview" hidden>
          <img id="block-image-thumb" alt="">
          <button id="block-image-remove" type="button">Remove image</button>
        </div>
        <label for="block-image-file">Image file</label>
        <input id="block-image-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif">
        <label for="block-image-alt">Image description</label>
        <input id="block-image-alt" type="text" maxlength="300">
      </details>
      <p id="block-status" role="status"></p>
      <div class="studio-actions">
        <button id="delete-studio-block" type="button" hidden>Remove section</button>
        <button id="apply-studio-block" class="studio-primary" type="submit">Apply to draft</button>
      </div>
    </form>
  </dialog>
  <dialog id="studio-page-dialog" aria-labelledby="studio-page-heading">
    <form id="studio-page-form">
      <div class="studio-field-head">
        <h2 id="studio-page-heading">New page</h2>
        <button id="close-studio-page" type="button" aria-label="Close page settings">Close</button>
      </div>
      <label for="new-page-title">Page title</label>
      <input id="new-page-title" type="text" maxlength="120" required autofocus>
      <label for="new-page-slug">Page address</label>
      <div class="studio-page-address"><span aria-hidden="true">/pages/</span>
        <input id="new-page-slug" type="text" maxlength="48" required spellcheck="false" autocomplete="off"
               aria-describedby="page-address-help">
      </div>
      <p id="page-address-help">Use lowercase letters, numbers and hyphens.</p>
      <label for="new-page-intro">Introduction <span>(optional)</span></label>
      <textarea id="new-page-intro" rows="3" maxlength="360"></textarea>
      <label class="studio-menu-toggle"><input id="new-page-menu" type="checkbox"> Show in the portfolio menu</label>
      <p id="page-form-status" role="status"></p>
      <div class="studio-actions">
        <button id="delete-studio-page" type="button" hidden>Remove page</button>
        <button id="apply-studio-page" class="studio-primary" type="submit">Create draft page</button>
      </div>
    </form>
  </dialog>
  ${commandPalette}
</body>
</html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
