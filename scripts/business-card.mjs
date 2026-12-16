import { escape, icon, safeLink } from './components.mjs';
import { commandAssets, commandPalette } from './commands.mjs';

export const businessCardPath = '/card/';
const contactPath = businessCardPath + 'contact.vcf';
const qrPath = '/muhammad-subhan-card-qr.png';

function contactText(value) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/[,;]/g, character => '\\' + character);
}

export function businessCard(data, origin, ready) {
  const { name, aboutPortrait, portrait, contact, education, memberships } = data;
  const address = new URL(businessCardPath, origin).href;
  const cardPortrait = contact.cardPortrait;
  const photo = cardPortrait || aboutPortrait || portrait;
  const photoPath = photo?.sources?.find(source => source.width >= 384)?.src || photo?.src;
  const linkedIn = contact.links.find(link => link.label === 'LinkedIn' && link.identity);
  const currentEducation = education?.find(entry => entry.current);
  const cardAffiliations = [
    ...(memberships || []).filter(membership => membership.abbreviation !== 'SAME'),
    ...(contact.cardAffiliations || []),
  ];
  const educationSubjects = currentEducation?.description?.replace(/\.$/, '');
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
  <link rel="preload" href="/images/card-oxblood-lacquer.webp" as="image">
  <link rel="stylesheet" href="/text-selection.css?v=frame-budget">
  <link rel="stylesheet" href="/business-card.css?v=23">
  <script src="/text-selection.js?v=card-foil" defer></script>
  <script src="/business-card.js?v=13" defer blocking="render"></script>
  ${commandAssets}
</head>
<body>
  <div class="salon" aria-hidden="true">
    <div class="salon-art"></div>
    <div class="salon-motes"><i></i><i></i><i></i><i></i><i></i><i></i></div>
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
      <div class="identity-ambience" aria-hidden="true"></div>
      <div class="identity-copy">
        <h1 id="card-name">${names.length ? `<span class="name-given">${escape(names.join(' '))}</span> ` : ''}<span class="name-family">${escape(family)}</span></h1>
        <p>${icon('map-pin')} ${escape(location)}</p>
      </div>
      ${photoPath ? `<div class="portrait-frame">
        <div class="portrait${cardPortrait ? ' portrait-close' : ''}">
          <img src="${safeLink(photoPath)}" alt="${escape(cardPortrait?.alt || 'Portrait of ' + name)}" width="${photo.width}" height="${photo.height}" decoding="async" fetchpriority="high">
        </div>
      </div>` : ''}
    </header>
    <div class="card-content">
    <nav class="actions" aria-label="Professional links">
      <a class="save" href="${contactPath}">${icon('identification-card')}<span>Save contact</span>${icon('download-simple', 'trailing')}</a>
      ${linkedIn ? `<a href="${safeLink(linkedIn.url)}">${icon('linkedin-logo')}<span>LinkedIn</span>${icon('arrow-up-right', 'trailing')}</a>` : ''}
      <a href="${safeLink(origin + '/')}">${icon('user-circle')}<span>Portfolio</span>${icon('arrow-up-right', 'trailing')}</a>
    </nav>
    <div class="card-share">
      <a id="profile-link" href="/about/">Professional profile</a>
      <button id="show-profile" type="button" aria-haspopup="dialog" hidden>Professional profile ${icon('arrow-up-right')}</button>
      <a id="qr-link" href="${qrPath}" download="Muhammad-Subhan-QR.png">Download QR</a>
      <button id="show-qr" type="button" aria-haspopup="dialog" hidden>Show QR</button>
    </div>
    <dl class="card-details">
      ${currentEducation ? `<div>
        <dt>${icon('graduation-cap')} Education</dt>
        <dd>${escape(currentEducation.title)}${currentEducation.date ? ` · ${escape(currentEducation.date)}` : ''}
          ${currentEducation.institution ? `<span>${escape(currentEducation.institution)}</span>` : ''}
          ${educationSubjects ? `<span class="card-subjects">${escape(educationSubjects)}</span>` : ''}
        </dd>
      </div>` : ''}
      <div>
        <dt>${icon('briefcase')} Professional focus</dt>
        <dd>Corporate and commercial law<span>M&amp;A, private equity and how buyers price risk</span></dd>
      </div>
      <div class="card-training">
        <dt>${icon('certificate')} Training</dt>
        <dd>Negotiation simulations and business finance coursework</dd>
      </div>
    </dl>
    ${cardAffiliations.length ? `<section class="card-affiliations" aria-labelledby="card-affiliations-title">
      <h2 id="card-affiliations-title">Affiliations</h2>
      <ul role="list">
        ${cardAffiliations.map(({ name: organisation, grade, chapter, logo, cardIcon, cardDetails }, index) => {
          const membership = [grade, chapter].filter(Boolean).join(' · ');
          const mark = logo
            ? `<span class="affiliation-mark affiliation-logo" aria-hidden="true"><img src="${safeLink(logo.src)}" alt="" width="${logo.width}" height="${logo.height}" decoding="async"></span>`
            : `<span class="affiliation-mark affiliation-icon" aria-hidden="true">${icon(cardIcon || 'identification-card')}</span>`;
          const title = escape(organisation);
          const role = membership ? `<small>${escape(membership)}</small>` : '';
          const label = `${mark}<span>${title}${role}</span>`;
          if (!cardDetails) return `<li><div class="affiliation-row">${label}</div></li>`;
          const id = `affiliation-${index + 1}`;
          return `<li>
          <button class="affiliation-row" type="button" aria-haspopup="dialog" aria-controls="${id}">${label}${icon('arrow-right', 'affiliation-arrow')}</button>
          <dialog class="card-dialog affiliation-dialog" id="${id}" aria-labelledby="${id}-title">
            <div class="affiliation-heading">
              ${mark}
              <div>
                <h2 id="${id}-title">${title}</h2>
                ${membership ? `<p>${escape(membership)}</p>` : ''}
              </div>
              <button class="card-dialog-close" type="button" aria-label="Close affiliation">${icon('x')}</button>
            </div>
            <dl class="affiliation-details">
              <div><dt>About the organisation</dt><dd>${escape(cardDetails.organisation)}</dd></div>
              <div><dt>My role</dt><dd>${escape(cardDetails.role)}</dd></div>
            </dl>
          </dialog>
        </li>`;
        }).join('\n        ')}
      </ul>
    </section>` : ''}
    </div>
    <div class="card-rim-light" aria-hidden="true"></div>
    <div class="card-ornaments" aria-hidden="true">
      <i class="card-scroll card-scroll-left"></i>
      <i class="card-scroll card-scroll-right"></i>
      <i class="card-crest"></i>
    </div>
  </main>
  <dialog id="card-profile" class="card-dialog" aria-labelledby="profile-title">
    <div class="card-dialog-heading">
      <h2 id="profile-title">Professional profile</h2>
      <button class="card-dialog-close" type="button" aria-label="Close professional profile">${icon('x')}</button>
    </div>
    <div class="profile-content">
      ${currentEducation ? `<section>
        <h3>${icon('graduation-cap')} Education</h3>
        <p>${escape(currentEducation.title)}${currentEducation.institution ? ` at ${escape(currentEducation.institution)}` : ''}.${educationSubjects ? ` ${escape(educationSubjects)}.` : ''}${currentEducation.date ? ` ${escape(currentEducation.date)}.` : ''}</p>
      </section>` : ''}
      <section>
        <h3>${icon('briefcase')} Corporate and commercial law</h3>
        <p>I plan to study law. In mergers and acquisitions, I’m interested in how a contract can change what a business is worth. If a major customer can walk away when the company changes hands, how should the buyer price that risk?</p>
        <a href="/insights/the-anatomy-of-a-corporate-acquisition/">My article on corporate acquisitions</a>
      </section>
      <section>
        <h3>${icon('certificate')} Negotiation and business finance</h3>
        <p>I completed NY Empire Academy’s two-day negotiation and public speaking workshop. In simulations, I practised explaining my position and listening for the other side’s priorities. I’ve also studied business finance and business administration through Alison.</p>
        <a href="/work/lead-influence-workshop/">What I practised at the workshop</a>
      </section>
      <section>
        <h3>${icon('cpu')} Technology and accountability</h3>
        <p>At UNESCO’s AI ethics forum in Riyadh, I looked at who should answer when a company relies on AI and something goes wrong. It made me curious about what businesses and vendors agree to in their contracts.</p>
        <a href="/work/unesco-ai-forum/">My reflection on the UNESCO forum</a>
      </section>
    </div>
  </dialog>
  <dialog id="card-qr" class="card-dialog" aria-labelledby="qr-title">
    <div class="card-dialog-heading">
      <h2 id="qr-title">Scan to open my card</h2>
      <button id="close-qr" class="card-dialog-close" type="button" aria-label="Close QR code">${icon('x')}</button>
    </div>
    <div class="qr-print">
      <img src="${qrPath}" alt="QR code for ${escape(address)}" width="888" height="888" loading="lazy">
    </div>
    <a class="qr-download" href="${qrPath}" download="Muhammad-Subhan-QR.png">${icon('download-simple')} Download QR PNG</a>
  </dialog>
  <div id="card-context" class="card-context" popover="manual" role="menu" aria-label="Card actions" hidden>
    <button type="button" role="menuitem" data-action="copy-selection">Copy selected text</button>
    <button type="button" role="menuitem" data-action="copy-link">Copy card link</button>
    <button type="button" role="menuitem" data-action="profile">Professional profile</button>
    <button type="button" role="menuitem" data-action="qr">Show QR</button>
    <button type="button" role="menuitem" data-action="skip">Skip intro</button>
  </div>
  <p id="card-feedback" class="card-feedback" popover="manual" role="status" hidden></p>
  ${commandPalette}
</body>
</html>`.replace(/^[\t ]+$/gm, '') };
}
