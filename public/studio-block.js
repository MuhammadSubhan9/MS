import { studioImageId, studioImageUrl } from './studio-config.js';

export const studioBlockId = /^studio-section-[a-f0-9]{16}$/;
export const studioBlockLimit = 6;

export function studioBlockLink(value) {
  if (typeof value !== 'string' || !value || value.length > 1000 || /[\s\\\u0000-\u001f]/.test(value)) return null;
  if (/^#[\da-z][\da-z_-]*$/i.test(value)) return value;
  try {
    if (value.startsWith('/')) {
      const base = 'https://portfolio.invalid';
      return !value.startsWith('//') && new URL(value, base).origin === base ? value : null;
    }
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? value : null;
  } catch { return null; }
}

function escape(text) {
  return String(text).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function renderStudioBlock(block) {
  if (!studioBlockId.test(block.id)) return '';
  const image = block.image && studioImageId.test(block.image.id) ? block.image : null;
  const link = studioBlockLink(block.url);
  const titleId = block.id + '-title';
  const paragraphs = block.body.split(/\n\s*\n/).map(value => `<p>${escape(value)}</p>`).join('');
  return `<section class="studio-added-section" id="${block.id}" tabindex="-1" aria-labelledby="${titleId}"${image ? ' data-with-image' : ''}>
    <div class="studio-added-copy">
      <h2 id="${titleId}">${escape(block.title)}</h2>
      <div class="reading">${paragraphs}</div>
      ${link && block.label ? `<a class="action-link" href="${escape(link)}">${escape(block.label)} <span aria-hidden="true">${link.startsWith('https:') ? '↗' : '→'}</span></a>` : ''}
    </div>
    ${image ? `<figure><img src="${studioImageUrl(image.id)}" width="${image.width}" height="${image.height}" loading="lazy" decoding="async" alt="${escape(image.alt)}"></figure>` : ''}
  </section>`;
}
