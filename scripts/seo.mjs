import { escape, safeLink } from './components.mjs';

export function identityProfiles(data) {
  return data.contact.links.filter(link => link.identity);
}

function personIdentity(name, origin, authorPath = '/') {
  return { '@type': 'Person', '@id': origin + '/#person', name, url: new URL(authorPath, origin).href };
}

function insightGraph(article, origin, canonical, authorPath, collection) {
  const breadcrumbs = [['Home', origin + '/'], ['Insights', origin + '/insights/']];
  if (collection) breadcrumbs.push([collection.label, origin + collection.path]);
  breadcrumbs.push([article.title, canonical]);
  const articleCover = article.cover || article.seo.image;
  return [{
    '@type': 'Article',
    '@id': canonical + '#article',
    headline: article.title,
    description: article.description,
    mainEntityOfPage: { '@id': canonical },
    isPartOf: { '@id': origin + '/#website' },
    author: personIdentity(article.author, origin, authorPath),
    datePublished: article.published,
    ...(article.updated && { dateModified: article.updated }),
    ...(articleCover && { image: [new URL(articleCover.src, origin).href] }),
    articleSection: article.category,
    inLanguage: 'en',
  }, {
    '@type': 'BreadcrumbList',
    '@id': canonical + '#breadcrumb',
    itemListElement: breadcrumbs.map(([name, item], index) => ({
      '@type': 'ListItem', position: index + 1, name, item,
    })),
  }];
}

function jsonLd(graph) {
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
  return `<script type="application/ld+json">${json.replaceAll('<', '\\u003c')}</script>`;
}

function structuredData(data, page, origin, canonical) {
  if (page.insight) return jsonLd(insightGraph(page.insight, origin, canonical, page.authorPath, page.collection));
  const home = page.path === '/';
  if (!home && page.path !== '/about/') return '';

  const websiteId = origin + '/#website';
  const authorPath = page.authorPath || (home ? '/' : page.path);
  const portrait = data.aboutPortrait || data.portrait;
  const sameAs = identityProfiles(data).map(link => {
    const url = new URL(link.url);
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('Identity profiles require public HTTPS URLs');
    }
    return url.href;
  });
  const memberships = (data.memberships || []).map(({ name, abbreviation, website }) => ({
    '@type': 'Organization',
    name,
    ...(abbreviation && { alternateName: abbreviation }),
    url: new URL(website).href,
  }));
  const person = {
    ...personIdentity(data.name, origin, authorPath),
    description: data.seo.description,
    ...(authorPath !== '/' && { mainEntityOfPage: { '@id': new URL(authorPath + '#profile', origin).href } }),
    ...(portrait && { image: {
      '@type': 'ImageObject',
      contentUrl: new URL(portrait.src, origin).href,
      caption: portrait.alt,
      width: { '@type': 'QuantitativeValue', value: portrait.width, unitText: 'px' },
      height: { '@type': 'QuantitativeValue', value: portrait.height, unitText: 'px' },
    } }),
    ...(sameAs.length && { sameAs }),
    ...(memberships.length && { memberOf: memberships }),
  };
  const pageEntity = home ? {
    '@type': 'WebSite',
    '@id': websiteId,
    url: canonical,
    name: data.name,
    inLanguage: 'en',
    about: { '@id': person['@id'] },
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
  return jsonLd([pageEntity, person]);
}

export function documentTitle(data, page) {
  return page.title || (page.path === '/'
    ? data.seo.title || data.name
    : `${page.label} | ${data.name}`);
}

export function searchMetadata({ data, page, origin, ready }) {
  const title = documentTitle(data, page);
  const indexed = ready && page.path !== '/404/';
  const essentials = [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(page.description)}">`,
    `<meta name="robots" content="${indexed ? 'index,follow,max-image-preview:large' : 'noindex,nofollow'}">`,
  ];
  if (!indexed) return essentials.join('\n  ');

  const canonical = new URL(page.path, origin).href;
  const homeSocial = page.path === '/' ? data.seo.homeSocial : undefined;
  const socialTitle = page.socialTitle || homeSocial?.title || title;
  const socialDescription = page.socialDescription || homeSocial?.description || page.description;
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
  if (page.insight) {
    tags.push(meta('property', 'article:published_time', page.insight.published),
      meta('property', 'article:section', page.insight.category));
    if (page.insight.updated) tags.push(meta('property', 'article:modified_time', page.insight.updated));
  }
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
