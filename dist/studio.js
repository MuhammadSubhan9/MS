import { isStudioPage, sectionOrder, studioImageLimit, studioImageUrl, studioPageLimit, studioPages, studioTextLimit } from './studio-config.js?v=3';
import { renderStudioBlock, studioBlockLimit, studioBlockLink } from './studio-block.js';
import { renderStudioMenu } from './studio-menu.js?v=1';

const el = id => document.getElementById(id);
const frame = el('studio-frame');
const pagePicker = el('studio-page');
const fieldText = el('field-text');
const fieldAlt = el('field-alt');
const confirmation = el('studio-confirm');
const blockDialog = el('studio-block-dialog');
const pageDialog = el('studio-page-dialog');
const status = el('studio-status');
const url = new URL(location.href);
let page = url.searchParams.get('page') || '/';
let state;
let draft = {};
let fields = [];
let sections = [];
let sectionStart;
let blockNodes = new Map();
let editingBlock;
let editingPage;
let customSlug = false;
let selected;
let device = 'desktop';
let pending = false;
let uploading = false;
let dragged;

function add(parent, tag, content) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  parent.append(node);
  return node;
}

function button(parent, label, action) {
  const control = add(parent, 'button', label);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
}

function isDirty() {
  return Boolean(state && JSON.stringify(draft) !== JSON.stringify(state.draft));
}

function updateControls() {
  el('save-draft').disabled = pending || uploading || !isDirty();
  el('review-publish').disabled = pending || uploading || !state || (!isDirty() && !state.unpublished);
}

function pageConfig(path = page) {
  if (Object.hasOwn(studioPages, path)) return studioPages[path];
  if (isStudioPage(path) && Object.hasOwn(draft, path)) return { label: draft[path].title, text: {}, images: {}, sections: {} };
  return null;
}

function createdPages() {
  return Object.entries(draft).filter(([path]) => isStudioPage(path));
}

function updatePageControls() {
  const custom = isStudioPage(page);
  el('new-studio-page').disabled = createdPages().length >= studioPageLimit;
  el('edit-studio-page').hidden = !custom;
  el('view-live').hidden = custom && !state.livePages?.includes(page);
  el('view-live').href = page;
  el('preview-title').textContent = pageConfig().label + ' preview';
  document.querySelector('[data-panel="content"]').hidden = custom;
  if (custom && !el('panel-content').hidden) setPanel('sections');
}

function refreshPagePicker() {
  pagePicker.replaceChildren();
  for (const [path, config] of [...Object.entries(studioPages), ...createdPages().map(([path, entry]) => [path, { label: entry.title }])]) {
    const option = add(pagePicker, 'option', config.label);
    option.value = path;
  }
  pagePicker.value = page;
}

function changeSet(type, path = page) {
  const changes = draft[path] ??= {};
  return changes[type] ??= {};
}

function tidy(path = page) {
  const changes = draft[path];
  if (!changes) return;
  for (const type of ['text', 'images']) {
    if (changes[type] && Object.keys(changes[type]).length === 0) delete changes[type];
  }
  if (Object.keys(changes).length === 0) delete draft[path];
}

async function api(path, options) {
  const response = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(15000), ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'The request could not be completed.'), { status: response.status });
  return data;
}

function requireUnlock(message) {
  el('studio-unlock').hidden = false;
  el('unlock-status').textContent = message;
}

function failure(error, target = status) {
  target.textContent = error.message || 'Try again in a moment.';
  if (error.status === 401) requireUnlock('Your session expired. Unlock to continue with your current edits.');
}

async function openStudio() {
  const latest = await api('/api/studio');
  el('studio-workspace').hidden = false;
  el('publish-controls').hidden = false;
  if (!state) {
    state = latest;
    draft = structuredClone(state.draft);
    showPage(page);
  } else {
    loadFrame();
  }
  el('studio-unlock').hidden = true;
  updateControls();
}

el('studio-unlock-form').addEventListener('submit', async event => {
  event.preventDefault();
  const control = event.submitter;
  const code = el('studio-code');
  control.disabled = true;
  el('unlock-status').textContent = 'Unlocking…';
  try {
    const result = await api('/api/now', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + code.value.trim() },
      body: JSON.stringify({ command: 'unlock' }),
    });
    code.value = '';
    try { localStorage.setItem('portfolio-tools-expires', String(result.expiresAt)); } catch { /* The cookie still unlocks Studio. */ }
    await openStudio();
  } catch (error) {
    requireUnlock(error.message);
  } finally {
    control.disabled = false;
  }
});

function setPanel(panel) {
  for (const tab of document.querySelectorAll('[data-panel]')) {
    const active = tab.dataset.panel === panel;
    tab.setAttribute('aria-pressed', String(active));
    el('panel-' + tab.dataset.panel).hidden = !active;
  }
}

for (const tab of document.querySelectorAll('[data-panel]')) {
  tab.addEventListener('click', () => setPanel(tab.dataset.panel));
}

function loadFrame() {
  frame.src = page + '?studio-preview=1';
}

function showPage(path) {
  page = pageConfig(path) ? path : '/';
  refreshPagePicker();
  updatePageControls();
  url.searchParams.set('page', page);
  history.replaceState(null, '', url);
  fields = [];
  sections = [];
  sectionStart = null;
  blockNodes = new Map();
  selected = null;
  renderFields();
  renderSections();
  renderHistory();
  loadFrame();
  fitFrame();
}

pagePicker.addEventListener('change', () => showPage(pagePicker.value));

function fitFrame() {
  const width = device === 'phone' ? 390 : 1360;
  const height = device === 'phone' ? 844 : 970;
  const scale = Math.min(1, el('preview-stage').clientWidth / width);
  const card = el('preview-card');
  card.style.width = width * scale + 'px';
  card.style.height = height * scale + 'px';
  card.toggleAttribute('data-phone', device === 'phone');
  frame.style.width = width + 'px';
  frame.style.height = height + 'px';
  frame.style.transform = 'scale(' + scale + ')';
}

new ResizeObserver(fitFrame).observe(el('preview-stage'));
for (const control of document.querySelectorAll('[data-width]')) {
  control.addEventListener('click', () => {
    device = control.dataset.width;
    for (const other of document.querySelectorAll('[data-width]')) {
      other.setAttribute('aria-pressed', String(other === control));
    }
    fitFrame();
  });
}

function byPosition(left, right) {
  return left.node.compareDocumentPosition(right.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

function originalText(node, paragraphs) {
  return paragraphs
    ? [...node.querySelectorAll('p')].map(paragraph => paragraph.textContent.trim()).join('\n\n')
    : node.textContent.trim();
}

frame.addEventListener('load', () => {
  let preview;
  try { preview = frame.contentDocument; } catch { return; }
  if (!state || !preview || preview.location.pathname !== page) return;
  if (!preview.querySelector('#main')) {
    status.textContent = 'The page preview could not be opened. Unlock Studio again if your session expired.';
    return;
  }
  const { text, images, sections: layout } = pageConfig();
  const style = preview.createElement('style');
  style.textContent = `
    html[data-studio-targets] [data-studio-target]:hover,
    html[data-studio-targets] [data-studio-active] { outline: 2px solid #9e5470 !important; outline-offset: 3px; cursor: text; }
    html[data-studio-targets] img[data-studio-target]:hover { cursor: pointer; }`;
  preview.head.append(style);
  fields = [
    ...Object.entries(text).map(([id, [label, selector, format]]) => ({ id, label, selector, format, type: 'text' })),
    ...Object.entries(images).map(([id, [label, selector, format]]) => ({ id, label, selector, format, type: 'images' })),
  ].map(field => ({ ...field, node: preview.querySelector(field.selector) })).filter(field => field.node);
  for (const field of fields) {
    const node = field.node;
    node.setAttribute('data-studio-target', '');
    if (field.type === 'text') {
      field.original = originalText(node, field.format === 'paragraphs');
      field.html = node.innerHTML;
    } else {
      field.attributes = Object.fromEntries(['src', 'srcset', 'sizes', 'alt', 'width', 'height'].map(name => [name, node.getAttribute(name)]));
      field.sources = [...(node.closest('picture')?.querySelectorAll('source') || [])]
        .map(source => [source, source.getAttribute('media')]);
    }
  }
  sections = Object.entries(layout).map(([id, [label, selector]]) => ({ id, label, node: preview.querySelector(selector) }))
    .filter(section => section.node).sort(byPosition);
  const comments = preview.createTreeWalker(preview.body, NodeFilter.SHOW_COMMENT);
  sectionStart = null;
  blockNodes = new Map();
  while (comments.nextNode()) {
    if (comments.currentNode.data === 'studio-insert') {
      sectionStart = comments.currentNode;
      break;
    }
  }
  preview.addEventListener('submit', event => event.preventDefault(), true);
  preview.addEventListener('click', event => {
    const target = event.target;
    const custom = el('edit-targets').checked && target.closest?.('.studio-added-section');
    const active = el('edit-targets').checked && fields.find(field => field.node.contains(target));
    if (custom || active || target.closest?.('a[href]')) event.preventDefault();
    if (!custom && !active) return;
    event.stopImmediatePropagation();
    if (custom) {
      setPanel('sections');
      openBlock(custom.id);
      return;
    }
    setPanel('content');
    chooseField(active, false);
    (active.type === 'text' ? fieldText : el('field-file')).focus({ preventScroll: !matchMedia('(max-width: 750px)').matches });
  }, true);
  preview.documentElement.toggleAttribute('data-studio-targets', el('edit-targets').checked);
  selected = null;
  applyDraft();
  renderFields();
  renderSections();
});

el('edit-targets').addEventListener('change', event => {
  frame.contentDocument?.documentElement.toggleAttribute('data-studio-targets', event.target.checked);
});

function applyField(field) {
  const value = draft[page]?.[field.type]?.[field.id];
  if (field.applied === value) return;
  field.applied = value;
  const node = field.node;
  if (field.type === 'text') {
    if (value === undefined) node.innerHTML = field.html;
    else if (field.format === 'paragraphs') {
      node.replaceChildren(...value.split(/\n\s*\n/).map(text => {
        const paragraph = node.ownerDocument.createElement('p');
        paragraph.textContent = text;
        return paragraph;
      }));
    } else node.textContent = value;
  } else {
    const attributes = value
      ? { src: studioImageUrl(value.id), srcset: null, sizes: null, alt: value.alt, width: value.width, height: value.height }
      : field.attributes;
    for (const [name, content] of Object.entries(attributes)) {
      if (content === null) node.removeAttribute(name);
      else node.setAttribute(name, String(content));
    }
    for (const [source, media] of field.sources) {
      if (value) source.media = 'not all';
      else if (media === null) source.removeAttribute('media');
      else source.media = media;
    }
  }
}

function pageSections() {
  const blocks = (draft[page]?.blocks || []).map(block => ({
    id: block.id, label: block.title, node: blockNodes.get(block.id)?.node, custom: true,
  })).filter(block => block.node);
  return [...sections, ...blocks];
}

function orderedSections() {
  return sectionOrder(pageSections().map(section => section.id), draft[page]?.order);
}

function applyBlocks() {
  if (!sectionStart) return;
  const blocks = draft[page]?.blocks || [];
  for (const [id, item] of blockNodes) {
    if (blocks.some(block => block.id === id)) continue;
    item.node.remove();
    blockNodes.delete(id);
  }
  for (const block of blocks) {
    const previous = blockNodes.get(block.id);
    const markup = renderStudioBlock(block);
    if (previous?.markup === markup) continue;
    const template = sectionStart.ownerDocument.createElement('template');
    template.innerHTML = markup;
    const node = template.content.firstElementChild;
    node.setAttribute('data-studio-target', '');
    if (previous) previous.node.replaceWith(node);
    else sectionStart.before(node);
    blockNodes.set(block.id, { node, markup });
  }
}

function applyOrder() {
  const wanted = orderedSections();
  const available = pageSections();
  const current = [...available].sort(byPosition);
  if (wanted.every((id, index) => id === current[index].id)) return;
  const nodes = new Map(available.map(section => [section.id, section.node]));
  const slots = current.map(({ node }) => {
    const slot = node.ownerDocument.createComment('studio position');
    node.before(slot);
    return slot;
  });
  slots.forEach((slot, index) => slot.replaceWith(nodes.get(wanted[index])));
}

function applyDraft() {
  fields.forEach(applyField);
  applyBlocks();
  applyOrder();
  const preview = frame.contentDocument;
  if (!preview || preview.location.pathname !== page) return;
  if (isStudioPage(page)) {
    const title = preview.getElementById('studio-created-title');
    const intro = preview.getElementById('studio-created-intro');
    if (title && intro) {
      title.textContent = draft[page].title;
      intro.textContent = draft[page].intro;
      intro.hidden = !draft[page].intro;
    }
  }
  const menu = createdPages().filter(([, entry]) => entry.menu).map(([path, entry]) => ({ path, title: entry.title }));
  renderStudioMenu(preview, menu, page);
}

function renderFields() {
  const list = el('field-list');
  list.replaceChildren();
  for (const field of fields) {
    field.control = button(list, field.label, () => chooseField(field));
    field.control.setAttribute('aria-pressed', String(field === selected));
  }
  el('field-editor').hidden = !selected;
}

function chooseField(field, scroll = true) {
  selected = field;
  for (const item of fields) {
    item.node.toggleAttribute('data-studio-active', item === field);
    item.control?.setAttribute('aria-pressed', String(item === field));
  }
  if (scroll) field.node.scrollIntoView({ block: 'center', behavior: 'instant' });
  const value = draft[page]?.[field.type]?.[field.id];
  el('field-editor').hidden = false;
  el('field-name').textContent = field.label;
  el('text-editor').hidden = field.type !== 'text';
  el('image-editor').hidden = field.type !== 'images';
  el('reset-field').disabled = value === undefined;
  el('upload-status').textContent = '';
  if (field.type === 'text') {
    fieldText.value = value ?? field.original;
    fieldText.rows = field.format === 'paragraphs' ? 7 : 3;
    el('paragraph-help').hidden = field.format !== 'paragraphs';
  } else {
    fieldAlt.value = value?.alt ?? field.attributes.alt ?? '';
    el('field-file').value = '';
  }
}

function editField(field, value) {
  if (value === undefined) {
    delete draft[page]?.[field.type]?.[field.id];
    tidy();
  } else changeSet(field.type)[field.id] = value;
  applyField(field);
  el('reset-field').disabled = value === undefined;
  status.textContent = isDirty() ? 'Unsaved changes' : '';
  updateControls();
}

fieldText.maxLength = studioTextLimit;
fieldText.addEventListener('input', () => {
  const value = fieldText.value.trim();
  editField(selected, value && value !== selected.original ? value : undefined);
});

fieldAlt.addEventListener('input', () => {
  const image = draft[page]?.images?.[selected.id];
  if (image) editField(selected, { ...image, alt: fieldAlt.value.trim() });
});

el('reset-field').addEventListener('click', () => {
  editField(selected, undefined);
  chooseField(selected, false);
});

async function prepareImage(file) {
  if (file.size > 24 * 1024 * 1024) throw new Error('Choose an image smaller than 24 MB.');
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [.88, .72, .55]) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
      if (blob?.type === 'image/webp' && blob.size <= studioImageLimit) return { blob, width: canvas.width, height: canvas.height };
    }
    throw new Error('Choose a smaller image.');
  } finally {
    image.close();
  }
}

el('field-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file || uploading) return;
  const path = page;
  const field = selected;
  const alt = field.format === 'decorative' ? '' : fieldAlt.value.trim() || field.label;
  const uploadStatus = el('upload-status');
  uploading = true;
  updateControls();
  uploadStatus.textContent = 'Preparing image…';
  try {
    const { blob, width, height } = await prepareImage(file);
    const { id } = await api('/api/studio-image', { method: 'POST', body: blob });
    changeSet('images', path)[field.id] = { id, alt, width, height };
    if (path === page) {
      const current = fields.find(item => item.type === 'images' && item.id === field.id);
      if (current) applyField(current);
      if (selected === current) chooseField(current, false);
    }
    status.textContent = 'Replacement image added to the draft.';
  } catch (error) {
    failure(error, path === page && selected === field ? uploadStatus : status);
  } finally {
    uploading = false;
    event.target.value = '';
    updateControls();
  }
});

function changeOrder(order) {
  const original = pageSections().map(section => section.id);
  if (order.every((id, index) => id === original[index])) {
    if (draft[page]) delete draft[page].order;
    tidy();
  } else (draft[page] ??= {}).order = order;
  applyOrder();
  renderSections();
  status.textContent = isDirty() ? 'Unsaved changes' : '';
  updateControls();
}

function moveSection(id, destination) {
  const order = orderedSections();
  order.splice(order.indexOf(id), 1);
  order.splice(destination, 0, id);
  changeOrder(order);
}

function renderSections() {
  const list = el('section-list');
  list.replaceChildren();
  const order = orderedSections();
  const available = pageSections();
  el('add-studio-section').disabled = !sectionStart || (draft[page]?.blocks?.length || 0) >= studioBlockLimit;
  el('reset-order').hidden = order.length < 2;
  el('reset-order').disabled = !draft[page]?.order;
  if (!order.length) {
    add(list, 'li', 'There are no movable sections on this page.');
    return;
  }
  order.forEach((id, index) => {
    const section = available.find(item => item.id === id);
    const row = add(list, 'li');
    row.draggable = order.length > 1;
    add(row, 'span', section.label);
    const controls = add(row, 'span');
    controls.className = 'studio-order-buttons';
    if (section.custom) button(controls, 'Edit', () => openBlock(id));
    for (const [step, symbol, direction] of [[-1, '↑', 'up'], [1, '↓', 'down']]) {
      const destination = index + step;
      const control = button(controls, symbol, () => {
        moveSection(id, destination);
        const newRow = list.children[destination];
        const buttons = newRow?.querySelectorAll('button:not(:disabled)');
        buttons?.[step < 0 ? 0 : buttons.length - 1]?.focus();
      });
      control.setAttribute('aria-label', 'Move ' + section.label + ' ' + direction);
      control.disabled = destination < 0 || destination >= order.length;
    }
    row.addEventListener('dragstart', event => {
      dragged = id;
      event.dataTransfer.setData('text/plain', id);
      event.dataTransfer.effectAllowed = 'move';
    });
    row.addEventListener('dragover', event => {
      if (dragged && dragged !== id) {
        event.preventDefault();
        row.setAttribute('data-drag-target', '');
      }
    });
    row.addEventListener('dragleave', () => row.removeAttribute('data-drag-target'));
    row.addEventListener('drop', event => {
      if (!dragged) return;
      event.preventDefault();
      moveSection(dragged, index);
      dragged = null;
    });
    row.addEventListener('dragend', () => {
      dragged = null;
      for (const item of list.children) item.removeAttribute('data-drag-target');
    });
  });
}

el('reset-order').addEventListener('click', () => changeOrder(pageSections().map(section => section.id)));

function updateBlockImage() {
  const image = editingBlock?.image;
  el('block-image-preview').hidden = !image;
  if (image) el('block-image-thumb').src = studioImageUrl(image.id);
  else el('block-image-thumb').removeAttribute('src');
  el('apply-studio-block').disabled = uploading;
}

function openBlock(id) {
  if (!sectionStart || blockDialog.open) return;
  const existing = (draft[page]?.blocks || []).find(block => block.id === id);
  if (!existing && (draft[page]?.blocks?.length || 0) >= studioBlockLimit) return;
  editingBlock = { id: existing?.id || 'studio-section-' + crypto.randomUUID().replaceAll('-', '').slice(0, 16), image: existing?.image };
  el('studio-block-heading').textContent = existing ? 'Edit section' : 'Add section';
  el('delete-studio-block').hidden = !existing;
  el('block-title').value = existing?.title || '';
  el('block-body').value = existing?.body || '';
  el('block-link-label').value = existing?.label || '';
  el('block-link-url').value = existing?.url || '';
  el('block-link').open = Boolean(existing?.url);
  el('block-image').open = Boolean(existing?.image);
  el('block-image-file').value = '';
  el('block-image-alt').value = existing?.image?.alt || '';
  el('block-status').textContent = '';
  updateBlockImage();
  blockDialog.showModal();
}

el('add-studio-section').addEventListener('click', () => openBlock());
el('close-studio-block').addEventListener('click', () => blockDialog.close());
blockDialog.addEventListener('close', () => { editingBlock = null; });

el('block-image-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file || uploading || !editingBlock) return;
  const editing = editingBlock;
  const message = el('block-status');
  uploading = true;
  updateBlockImage();
  updateControls();
  message.textContent = 'Preparing image…';
  try {
    const { blob, width, height } = await prepareImage(file);
    const { id } = await api('/api/studio-image', { method: 'POST', body: blob });
    if (editingBlock !== editing) return;
    editing.image = { id, width, height };
    message.textContent = '';
  } catch (error) {
    if (editingBlock === editing) failure(error, message);
  } finally {
    uploading = false;
    event.target.value = '';
    updateBlockImage();
    updateControls();
  }
});

el('block-image-remove').addEventListener('click', () => {
  editingBlock.image = undefined;
  el('block-image-alt').value = '';
  updateBlockImage();
});

function changeBlocks(blocks) {
  const patch = draft[page] ??= {};
  if (blocks.length) patch.blocks = blocks;
  else delete patch.blocks;
  if (patch.order) {
    const ids = [...Object.keys(pageConfig().sections), ...blocks.map(block => block.id)];
    patch.order = patch.order.filter(id => ids.includes(id));
    if (!patch.order.length) delete patch.order;
  }
  tidy();
  applyDraft();
  renderSections();
  updateControls();
  status.textContent = isDirty() ? 'Unsaved changes' : '';
}

el('studio-block-form').addEventListener('submit', event => {
  event.preventDefault();
  if (uploading || !editingBlock) return;
  const title = el('block-title').value.trim();
  const body = el('block-body').value.trim();
  const label = el('block-link-label').value.trim();
  const address = el('block-link-url').value.trim();
  const alt = el('block-image-alt').value.trim();
  const message = el('block-status');
  if (!title || !body) {
    message.textContent = 'Enter a heading and some text.';
    return;
  }
  if ((label || address) && (!label || !studioBlockLink(address))) {
    el('block-link').open = true;
    message.textContent = 'Enter link text and a valid site path or HTTPS address.';
    el('block-link-url').focus();
    return;
  }
  if (editingBlock.image && !alt) {
    el('block-image').open = true;
    message.textContent = 'Add a short image description.';
    el('block-image-alt').focus();
    return;
  }
  const block = { id: editingBlock.id, title, body };
  if (label) Object.assign(block, { label, url: address });
  if (editingBlock.image) block.image = { ...editingBlock.image, alt };
  const previous = draft[page]?.blocks || [];
  const updated = previous.some(item => item.id === block.id)
    ? previous.map(item => item.id === block.id ? block : item)
    : [...previous, block];
  changeBlocks(updated);
  blockDialog.close();
  blockNodes.get(block.id)?.node.scrollIntoView({ block: 'nearest', behavior: 'instant' });
});

el('delete-studio-block').addEventListener('click', () => {
  changeBlocks((draft[page]?.blocks || []).filter(block => block.id !== editingBlock.id));
  blockDialog.close();
});

function openPageSettings(path) {
  const entry = path && draft[path];
  editingPage = entry ? path : null;
  customSlug = Boolean(entry);
  el('studio-page-heading').textContent = entry ? 'Page settings' : 'New page';
  el('new-page-title').value = entry?.title || '';
  el('new-page-slug').value = entry ? path.slice('/pages/'.length, -1) : '';
  el('new-page-slug').readOnly = Boolean(entry);
  el('page-address-help').textContent = entry
    ? 'This address stays the same when you rename the page.'
    : 'Use lowercase letters, numbers and hyphens.';
  el('new-page-intro').value = entry?.intro || '';
  el('new-page-menu').checked = entry?.menu || false;
  el('delete-studio-page').hidden = !entry;
  el('apply-studio-page').textContent = entry ? 'Apply to draft' : 'Create draft page';
  el('page-form-status').textContent = '';
  pageDialog.showModal();
}

el('new-studio-page').addEventListener('click', () => openPageSettings());
el('edit-studio-page').addEventListener('click', () => openPageSettings(page));
el('close-studio-page').addEventListener('click', () => pageDialog.close());
el('new-page-slug').addEventListener('input', () => { customSlug = true; });
el('new-page-title').addEventListener('input', event => {
  if (customSlug) return;
  el('new-page-slug').value = event.target.value.normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-|-$/g, '');
});

el('studio-page-form').addEventListener('submit', event => {
  event.preventDefault();
  const title = el('new-page-title').value.trim();
  const path = editingPage || '/pages/' + el('new-page-slug').value.trim() + '/';
  const message = el('page-form-status');
  if (!title || !isStudioPage(path)) {
    message.textContent = 'Enter a title and an address using lowercase letters, numbers and hyphens.';
    return;
  }
  if (!editingPage && Object.hasOwn(draft, path)) {
    message.textContent = 'A page already uses that address.';
    el('new-page-slug').focus();
    return;
  }
  draft[path] = {
    ...draft[path], title,
    intro: el('new-page-intro').value.trim(),
    menu: el('new-page-menu').checked,
  };
  pageDialog.close();
  if (path === page) {
    refreshPagePicker();
    updatePageControls();
    applyDraft();
  } else {
    showPage(path);
    setPanel('sections');
  }
  updateControls();
  status.textContent = isDirty() ? 'Unsaved changes' : '';
});

el('delete-studio-page').addEventListener('click', () => {
  const path = editingPage;
  pageDialog.close();
  confirm('Remove this page from the draft?', 'Publishing this draft removes the page and its menu link from the public site. You can recover it from an earlier version.', 'Remove page', () => {
    delete draft[path];
    showPage('/');
    updateControls();
    status.textContent = 'Page removed from the draft.';
  });
});

function confirm(title, copy, label, action) {
  el('confirm-title').textContent = title;
  el('confirm-copy').textContent = copy;
  el('confirm-action').textContent = label;
  confirmation.returnValue = '';
  confirmation.addEventListener('close', () => {
    if (confirmation.returnValue === 'confirm') action();
  }, { once: true });
  confirmation.showModal();
}

function renderHistory() {
  const list = el('version-list');
  list.replaceChildren();
  const format = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' });
  for (const version of state?.history || []) {
    const item = add(list, 'li');
    const label = add(item, 'div', 'Version ' + version.id + (version.id === state.liveId ? ' · Live' : ''));
    const time = add(label, 'time', format.format(new Date(version.publishedAt)));
    time.dateTime = version.publishedAt;
    button(item, 'Load', () => requestVersion(version.id));
  }
  if (!list.children.length) add(list, 'li', 'Published versions will appear here.');
}

function requestVersion(id) {
  if (pending || uploading) return;
  confirm(id ? 'Load version ' + id + '?' : 'Load the original site?', 'This replaces the edits in your open draft. The public site stays on the published version until you publish again.', 'Load as draft', async () => {
    pending = true;
    updateControls();
    try {
      draft = id ? (await api('/api/studio?version=' + id)).draft : {};
      if (!pageConfig()) showPage('/');
      else {
        refreshPagePicker();
        updatePageControls();
        applyDraft();
        renderSections();
        if (selected) chooseField(selected, false);
      }
      status.textContent = 'Version loaded into the draft.';
    } catch (error) {
      failure(error);
    } finally {
      pending = false;
      updateControls();
    }
  });
}

el('base-version').addEventListener('click', () => requestVersion(null));

async function writeDraft(publish) {
  if (pending || uploading) return;
  const snapshot = structuredClone(draft);
  pending = true;
  updateControls();
  status.textContent = publish ? 'Publishing…' : 'Saving draft…';
  try {
    state = await api('/api/studio', {
      method: publish ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ revision: state.revision, draft: snapshot }),
    });
    updatePageControls();
    renderHistory();
    status.textContent = publish ? 'Published to the live site.' : 'Private draft saved.';
  } catch (error) {
    failure(error);
  } finally {
    pending = false;
    updateControls();
  }
}

el('save-draft').addEventListener('click', () => writeDraft(false));
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's' &&
      !el('studio-workspace').hidden && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    if (isDirty()) writeDraft(false);
  }
});
el('review-publish').addEventListener('click', () => {
  confirm('Publish the draft?', 'All changes in this draft will go live together. You can load an earlier version from History.', 'Publish changes', () => writeDraft(true));
});
addEventListener('beforeunload', event => { if (isDirty()) event.preventDefault(); });

function restoreStudioSession() {
  openStudio().catch(error => requireUnlock(error.status === 401 ? 'Use the same code you use to publish Now updates.' : error.message));
}
addEventListener('portfolio-tools-unlocked', restoreStudioSession);
addEventListener('portfolio-tools-locked', () => {
  el('studio-workspace').hidden = true;
  el('publish-controls').hidden = true;
  requireUnlock('Unlock Studio to continue.');
});
restoreStudioSession();
