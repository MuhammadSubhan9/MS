export function studioSection(key, html) {
  return html ? `<!--studio:${key}-->${html}<!--/studio:${key}-->` : '';
}

export function reorderStudioSections(html, keys, order) {
  if (!order?.length) return html;
  const pattern = /<!--studio:([a-z-]+)-->([\s\S]*?)<!--\/studio:\1-->/g;
  const blocks = new Map([...html.matchAll(pattern)].filter(([, key]) => Object.hasOwn(keys, key))
    .map(([block, key]) => [key, block]));
  const ordered = [...order.filter(key => blocks.has(key)), ...[...blocks.keys()].filter(key => !order.includes(key))];
  let index = 0;
  return html.replace(pattern, (block, key) => blocks.has(key) ? blocks.get(ordered[index++]) : block);
}
