import { renderStudioBlock } from '../public/studio-block.js';

export const studioSectionStart = '<!--studio-insert-->';
export const studioPageShell = {
  asset: '/studio-page-shell/',
  path: '/pages/studio-template/',
  title: '__STUDIO_PAGE_TITLE__',
  description: '__STUDIO_PAGE_DESCRIPTION__',
  body: '<!--studio-page-body-->',
};

export function studioSection(key, html) {
  return html ? `<!--studio:${key}-->${html}<!--/studio:${key}-->` : '';
}

export function reorderStudioSections(html, keys, order = [], additions = []) {
  if (additions.length) {
    const added = additions.map(block => studioSection(block.id, renderStudioBlock(block))).join('');
    html = html.replace(studioSectionStart, () => added);
    keys = { ...keys, ...Object.fromEntries(additions.map(block => [block.id, true])) };
  }
  if (!order.length) return html;
  const pattern = /<!--studio:([a-z\d-]+)-->([\s\S]*?)<!--\/studio:\1-->/g;
  const blocks = new Map([...html.matchAll(pattern)].filter(([, key]) => Object.hasOwn(keys, key))
    .map(([block, key]) => [key, block]));
  const ordered = [...order.filter(key => blocks.has(key)), ...[...blocks.keys()].filter(key => !order.includes(key))];
  let index = 0;
  return html.replace(pattern, (block, key) => blocks.has(key) ? blocks.get(ordered[index++]) : block);
}
