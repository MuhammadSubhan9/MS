import { escape, safeLink } from './components.mjs';

export function identityProfiles(data) {
  return data.contact.links.filter(link => link.identity);
}

function structuredData(data, page, origin, canonical) {
  const home = page.path === '/';
  if (!home && page.path !== '/about/') return '';

  const websiteId = origin + '/#website';
  const portrait = page.path === '/about/' ? data.aboutPortrait || data.portrait : data.portrait;
  const sameAs = identityProfiles(data).map(link => {
    const url = new URL(link.url);
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('Identity profiles require public HTTPS URLs');
    }
    return url.href;
  });
  const person = {
    '@type': 'Person',
    '@id': origin + '/#person',
    name: data.name,
    url: origin + '/',
    description: data.seo.description,
    ...(portrait && { image: new URL(portrait.src, origin).href }),
    ...(sameAs.length && { sameAs }),
  };
  const pageEntity = home ? {
    '@type': 'WebSite',
    '@id': websiteId,
    url: canonical,
    name: data.name,
    inLanguage: 'en',
    publisher: { '@id': person['@id'] },
  } : {
    '@type': 'ProfilePage',
    '@id': canonical + '#profile',
    url: canonical,
    name: page.title,
    description: page.description,
    inLanguage: 'en',
    isPartOf: { '@id': websiteId },
    mainEntity: { '@id': person['@id'] },
  };
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': [pageEntity, person] });
  return `<script type="application/ld+json">${json.replaceAll('<', '\\u003c')}</script>`;
}

export function searchMetadata({ data, page, origin, ready }) {
  const title = page.title || (page.path === '/'
    ? data.seo.title || data.name
    : `${page.label} | ${data.name}`);
  const indexed = ready && page.path !== '/404/';
  const essentials = [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(page.description)}">`,
    `<meta name="robots" content="${indexed ? 'index,follow,max-image-preview:large' : 'noindex,nofollow'}">`,
  ];
  if (!indexed) return essentials.join('\n  ');

  const canonical = new URL(page.path, origin).href;
  const homeSocial = page.path === '/' ? data.seo.homeSocial : undefined;
  const socialTitle = homeSocial?.title || title;
  const socialDescription = homeSocial?.description || page.description;
  const social = page.socialImage || data.seo.image;
  const meta = (kind, key, value) => `<meta ${kind}="${key}" content="${escape(value)}">`;
  const tags = [
    ...essentials,
    `<link rel="canonical" href="${safeLink(canonical)}">`,
    meta('property', 'og:url', canonical),
    meta('property', 'og:type', page.type || 'website'),
    meta('property', 'og:site_name', data.name),
    meta('property', 'og:title', socialTitle),
    meta('property', 'og:description', socialDescription),
    meta('name', 'twitter:title', socialTitle),
    meta('name', 'twitter:description', socialDescription),
  ];
  if (social) {
    const image = new URL(social.src, origin).href;
    const landscape = social.width >= 300 && social.height >= 157 && social.width / social.height >= 1.5;
    tags.push(
      meta('property', 'og:image', image),
      meta('property', 'og:image:alt', social.alt),
      meta('property', 'og:image:width', social.width),
      meta('property', 'og:image:height', social.height),
      meta('name', 'twitter:card', landscape ? 'summary_large_image' : 'summary'),
      meta('name', 'twitter:image', image),
      meta('name', 'twitter:image:alt', social.alt),
    );
  } else {
    tags.push(meta('name', 'twitter:card', 'summary'));
  }
  const schema = structuredData(data, { ...page, title }, origin, canonical);
  if (schema) tags.push(schema);
  return tags.join('\n  ');
}
