import { escape, icon, safeLink } from './components.mjs';

export const businessCardPath = '/card/';
const contactPath = businessCardPath + 'contact.vcf';
const qrPath = '/muhammad-subhan-card-qr.png';

function contactText(value) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/[,;]/g, character => '\\' + character);
}

export function businessCard(data, origin, ready) {
  const { name, aboutPortrait, portrait, contact, education, memberships } = data;
  const address = new URL(businessCardPath, origin).href;
  const photo = aboutPortrait || portrait;
  const photoPath = photo?.sources?.find(source => source.width >= 384)?.src || photo?.src;
  const linkedIn = contact.links.find(link => link.label === 'LinkedIn' && link.identity);
  const currentEducation = education?.find(entry => entry.current);
  const cardAffiliations = [
    ...(memberships || []).filter(membership => membership.abbreviation !== 'SAME'),
    ...(contact.cardAffiliations || []),
  ];
  const educationDetails = [currentEducation?.description?.replace(/\.$/, ''), currentEducation?.date].filter(Boolean);
  const description = 'International A Level student in Riyadh with an interest in corporate and commercial law, especially mergers and acquisitions.';
  const title = name + ' | Contact Card';
  const names = name.trim().split(/\s+/);
  const family = names.pop();
  const initials = [names[0], family].map(part => part?.[0]).join('');
  const location = contact.location || 'Riyadh, Saudi Arabia';
  const phone = contact.cardPhone;
  if (phone !== undefined && (typeof phone !== 'string' || !/^\+[1-9]\d{1,14}$/.test(phone))) {
    throw new Error('Card phone requires an international number with a leading +');
  }
  const vcard = [
    'BEGIN:VCARD', 'VERSION:3.0',
    'N:' + contactText(family) + ';' + contactText(names.join(' ')) + ';;;', 'FN:' + contactText(name),
    phone && 'TEL;TYPE=CELL:' + phone,
    'EMAIL;TYPE=INTERNET:' + contactText(contact.email), 'URL:' + address,
    linkedIn && 'URL:' + linkedIn.url, 'END:VCARD', '',
  ].filter(value => value !== false && value !== undefined).join('\r\n');

  return { vcard, html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#19060d">
  <meta name="description" content="${escape(description)}">
  ${ready ? `<link rel="canonical" href="${safeLink(address)}">` : '<meta name="robots" content="noindex,nofollow">'}
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:url" content="${escape(address)}">
  ${photoPath ? `<meta property="og:image" content="${escape(new URL(photoPath, origin).href)}">` : ''}
  <title>${escape(title)}</title>
  <link rel="icon" href="/favicon.svg?v=5" type="image/svg+xml">
  <link rel="preload" href="/fonts/welcome-editorial.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/images/card-velvet-salon.webp" as="image" media="(orientation: landscape)">
  <link rel="preload" href="/images/card-velvet-salon-mobile.webp" as="image" media="(orientation: portrait)">
  <link rel="preload" href="/images/card-engraved-foil.webp" as="image">
  <link rel="stylesheet" href="/business-card.css?v=10">
  <script src="/business-card.js?v=7" defer blocking="render"></script>
</head>
<body>
  <div class="salon" aria-hidden="true">
    <div class="salon-art"></div>
    <div class="salon-light"></div>
  </div>
  <div id="letter-opening" class="letter-opening" hidden>
    <div class="salon-wings" aria-hidden="true"><i></i><i></i></div>
    <div class="letter-scene" aria-hidden="true">
      <div class="foil-orbit"></div>
      <div class="envelope">
        <div class="envelope-back"></div>
        <div class="envelope-lid envelope-lid-front"></div>
        <div class="envelope-lid envelope-lid-back"></div>
        <div class="envelope-pocket"></div>
        <div class="envelope-seal">${escape(initials)}</div>
        <div class="seal-sparks">${'<i></i>'.repeat(12)}</div>
      </div>
    </div>
    <button id="skip-letter" type="button">Skip intro</button>
  </div>
  <main class="card" aria-labelledby="card-name">
    <header class="identity">
      <div class="identity-copy">
        <h1 id="card-name">${names.length ? `<span class="name-given">${escape(names.join(' '))}</span> ` : ''}<span class="name-family">${escape(family)}</span></h1>
        <p>${escape(location)}</p>
      </div>
      ${photoPath ? `<div class="portrait-frame"><img class="portrait" src="${safeLink(photoPath)}" alt="Portrait of ${escape(name)}" width="${photo.width}" height="${photo.height}" decoding="async"></div>` : ''}
    </header>
    <div class="card-content">
    <nav class="actions" aria-label="Professional links">
      <a class="save" href="${contactPath}">${icon('identification-card')}<span>Save contact</span>${icon('download-simple', 'trailing')}</a>
      ${linkedIn ? `<a href="${safeLink(linkedIn.url)}">${icon('linkedin-logo')}<span>LinkedIn</span>${icon('arrow-up-right', 'trailing')}</a>` : ''}
      <a href="${safeLink(origin + '/')}">${icon('user-circle')}<span>Portfolio</span>${icon('arrow-up-right', 'trailing')}</a>
    </nav>
    <div class="card-share">
      <span>${escape(new URL(address).host + businessCardPath)}</span>
      <a id="qr-link" href="${qrPath}" download="Muhammad-Subhan-QR.png">Download QR</a>
      <button id="show-qr" type="button" hidden>Show QR</button>
    </div>
    <dl class="card-details">
      ${currentEducation ? `<div>
        <dt>Education</dt>
        <dd>${escape(currentEducation.title)}${educationDetails.length ? `<span>${escape(educationDetails.join(' · '))}</span>` : ''}</dd>
      </div>` : ''}
      <div>
        <dt>Professional focus</dt>
        <dd>Corporate and commercial law<span>Mergers and acquisitions · Private equity</span></dd>
      </div>
    </dl>
    ${cardAffiliations.length ? `<section class="card-affiliations" aria-labelledby="card-affiliations-title">
      <h2 id="card-affiliations-title">Affiliations</h2>
      <ul role="list">
        ${cardAffiliations.map(({ name: organisation, grade, chapter }) => {
          const membership = [grade, chapter].filter(Boolean).join(' · ');
          return `<li><span>${escape(organisation)}</span>${membership ? `<small>${escape(membership)}</small>` : ''}</li>`;
        }).join('\n        ')}
      </ul>
    </section>` : ''}
    </div>
  </main>
  <dialog id="card-qr" aria-labelledby="qr-title">
    <div class="qr-heading">
      <h2 id="qr-title">Scan to open my card</h2>
      <button id="close-qr" type="button" aria-label="Close QR code">${icon('x')}</button>
    </div>
    <div class="qr-print">
      <img src="${qrPath}" alt="QR code for ${escape(address)}" width="888" height="888" loading="lazy">
    </div>
    <a class="qr-download" href="${qrPath}" download="Muhammad-Subhan-QR.png">${icon('download-simple')} Download QR PNG</a>
  </dialog>
</body>
</html>`.replace(/^[\t ]+$/gm, '') };
}
