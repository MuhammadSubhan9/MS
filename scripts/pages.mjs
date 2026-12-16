import {
  action, chronology, escape, glossary, hasDetail, icon, image, paragraphs, projectEntry,
  publicationDate, safeLink, section, sectionIcons, sharedHeading,
} from './components.mjs';
import { findNovel, novelContent, novelPath, oldNovelPath } from './novel.mjs';
import { contactPage } from './contact.mjs';
import { nowSection, parseNow, renderNowPreview } from './now.mjs';
import { capabilitiesCards, evidenceMap, portfolioRecords } from './portfolio-features.mjs';
import { journeyPage } from './journey.mjs';
import { identityProfiles } from './seo.mjs';
import { createInsights, insightEntryLinks, insightPath } from './insights.mjs';
import { studioSection, studioSectionStart } from './studio-markup.mjs';

function homePage(data, { hasAbout, hasContact, selected, insightPages }) {
  const { education, projects, portrait, writing, contact } = data;
  const portraitMarkup = image(portrait, {
    eager: true,
    sizes: '(max-width: 700px) min(100vw - 2.5rem, 352px), (max-width: 1200px) 41vw, 470px',
  });
  const currentEducation = education.find(item => item.current) || education[0];
  const profile = hasAbout ? `<section class="home-section home-profile container" id="background" aria-labelledby="profile-title" tabindex="-1">
    <div class="home-profile-story" data-reveal>
      <p class="eyebrow">Background</p>
      <h2 id="profile-title">${escape(data.homeProfileTitle || 'About me')}</h2>
      <div class="reading">${paragraphs(data.homeProfile || data.biography.slice(0, 1))}</div>
      ${action('/about/', `About ${data.name}`)}
    </div>
    ${currentEducation || data.currentFocus || data.futureDirection ? `<dl class="home-facts" data-reveal>
      ${currentEducation ? `<div>
        <dt class="icon-label">${icon('graduation-cap')}Education</dt>
        <dd><p class="home-fact-title">${escape(currentEducation.title)}</p>
        ${currentEducation.institution ? `<p>${escape(currentEducation.institution)}</p>` : ''}
        ${currentEducation.description ? `<p>${escape(currentEducation.description)}</p>` : ''}
        ${currentEducation.date ? `<p class="meta">${escape(currentEducation.date)}</p>` : ''}</dd>
      </div>` : data.currentFocus ? `<div><dt>Currently</dt><dd>${escape(data.currentFocus)}</dd></div>` : ''}
      ${data.futureDirection ? `<div><dt class="icon-label">${icon('signpost')}Looking ahead</dt><dd>${insightLinks(data.futureDirection, escape)}</dd></div>` : ''}
    </dl>` : ''}
  </section>` : '';
  const featuredWork = selected[0] || projects[0];
  const jumpId = item => `selected-${item.slug}`;
  const work = featuredWork ? `<section class="home-section home-work" id="selected-work" aria-labelledby="home-work-title" tabindex="-1" data-header-surface>
    <div class="container">
      <div class="experience-stage">
        <div class="experience-sticky">
          <div class="home-section-heading" data-reveal>
            <h2 id="home-work-title">Selected experiences</h2>
            ${action('/work/', 'Browse experiences')}
          </div>
          ${selected.length > 1 ? `<nav class="experience-jumps" aria-label="Jump to a selected experience">
            ${selected.map(item => `<a href="#${jumpId(item)}">${escape(item.showcaseLabel || item.title)}</a>`).join('')}
          </nav>` : ''}
          <div class="experience-window">
            <div class="experience-track">
              ${projectEntry({ ...featuredWork, image: featuredWork.homeImage ?? featuredWork.image }, { heading: 'h3', featured: true, actionLabel: 'Read more', jumpId: jumpId(featuredWork) })}
              ${selected.length > 1 ? `<div class="home-work-list">
                ${selected.slice(1).map(item => projectEntry(item, { heading: 'h3', showSummary: !item.image, actionLabel: 'Read more', jumpId: jumpId(item) })).join('')}
              </div>` : ''}
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>` : '';
  const book = writing.find(item => item.selected) || writing[0];
  const featuredNovel = findNovel(writing);
  const bookRoute = featuredNovel ? novelPath : book && hasDetail(book) ? safeLink(`/writing/${book.slug}/`) : '';
  const writingFeature = book ? `<section class="home-section home-writing${featuredNovel ? ' home-writing-novel' : ''}" id="writing" aria-labelledby="home-writing-title" tabindex="-1" data-header-surface="dark">
    <div class="container home-writing-layout"${bookRoute && !featuredNovel ? ` data-motion-route="${bookRoute}"` : ''}>
      <div class="home-writing-copy" data-reveal>
        <p class="eyebrow">Writing</p>
        <h2 id="home-writing-title">${escape(book.title)}</h2>
        ${book.category ? `<p class="meta">${escape(book.category)}</p>` : ''}
        ${featuredNovel && data.writingPractice ? `<p class="home-writing-practice">${escape(data.writingPractice)}</p>` : ''}
        <p class="home-writing-hook">${escape(book.description)}</p>
        ${paragraphs(book.body?.slice(0, 1))}
        <div class="home-writing-actions">${action(bookRoute || '/writing/', featuredNovel ? 'Explore the novel' : 'Read the teaser', 'button-link', '', 'book-open-text')}
          ${featuredNovel ? action(novelPath + '#excerpt', 'Read the opening pages') : ''}</div>
      </div>
      ${image(book.image, {
        sizes: '(max-width: 700px) 210px, 280px',
        link: { href: bookRoute || '/writing/', label: `Open ${book.title}` },
      })}
    </div>
  </section>` : '';
  const note = data.now ? parseNow(data.now) : null;
  const now = note ? nowSection(note) : '';
  const nextSection = work ? '#selected-work' : profile ? '#background' : now ? '#now' : writingFeature ? '#writing' : '';
  const contactFeature = hasContact ? `<section class="home-section home-contact container" aria-labelledby="home-contact-title">
    <div data-reveal>
      <h2 id="home-contact-title">Get in touch</h2>
      ${contact.introduction ? `<p>${escape(contact.introduction)}</p>` : ''}
    </div>
    <div class="home-contact-links" data-reveal>
      ${action('/contact/', 'Contact me', 'button-link', '', 'envelope-simple')}
    </div>
  </section>` : '';
  const leapReport = projects.find(item => item.slug === 'leap-riyadh' && hasDetail(item));
  const portfolioAction = leapReport
    ? action('/work/leap-riyadh/', 'Read my LEAP report', 'button-link button-outline')
    : nextSection ? action(nextSection, work ? 'See selected experiences' : 'Explore the portfolio', 'button-link button-outline') : '';
  const actions = [
    hasAbout ? action('/about/', 'About me', 'button-link') : '',
    portfolioAction,
    !portfolioAction && hasContact ? action('/contact/', 'Get in touch') : '',
  ].join('');
  const nameLines = data.name.trim().split(/\s+(?=\S+$)/);
  return `
    <section class="home-opening" id="person" aria-labelledby="home-title" data-header-surface="opening">
      <div class="container home-masthead${portraitMarkup ? ' home-masthead-portrait' : ''}">
        <div class="home-title">
          ${data.descriptor ? `<p class="eyebrow">${escape(data.descriptor)}</p>` : ''}
          <h1 id="home-title">${nameLines.map(line => `<span class="name-line"><span>${escape(line)}</span></span>`).join(' ')}</h1>
          <div class="home-intro-copy">
            ${data.introduction.length ? `<div class="lead">${paragraphs(data.introduction)}</div>` : ''}
            ${actions ? `<nav class="text-actions" aria-label="Explore the portfolio">${actions}</nav>` : ''}
            ${featuredNovel?.downloads?.length ? `<a class="home-book-release" href="${novelPath}#download">
              <span class="home-book-release-status">Out now</span>
              <span class="home-book-release-copy">
                <cite>${escape(featuredNovel.title)}</cite>
                <span>Free PDF and EPUB downloads</span>
              </span>
              ${icon('arrow-right')}
            </a>` : ''}
          </div>
        </div>
        ${portraitMarkup}
      </div>
    </section>
    ${featuredNovel?.downloads?.length ? `<dialog class="home-book-announcement" data-book-announcement aria-labelledby="book-announcement-title" aria-describedby="book-announcement-detail">
      <form method="dialog" class="home-book-announcement-dismiss">
        <button type="submit" aria-label="Close book announcement" autofocus>${icon('x')}</button>
      </form>
      <div class="home-book-announcement-art">
        ${image(featuredNovel.image, { decorative: true, sizes: '(max-width: 560px) 122px, 208px' })}
      </div>
      <div class="home-book-announcement-copy">
        <p class="eyebrow">Out now</p>
        <h2 id="book-announcement-title">${escape(featuredNovel.title)}</h2>
        <p id="book-announcement-detail">${escape(featuredNovel.description)}</p>
        <div class="home-book-announcement-actions">
          ${action(novelPath + '#download', 'Get the book', 'button-link', '', 'download-simple')}
          <span>Free PDF &amp; EPUB</span>
        </div>
      </div>
    </dialog>
    <script src="/book-announcement.js?v=conservatory" defer></script>` : ''}
    ${note ? `<div class="home-intro-band">
      <div class="container home-intro">
        ${renderNowPreview(note)}
      </div>
    </div>` : ''}
    ${studioSection('background', profile)}${now}${studioSection('selected-work', work)}${insightPages}${writingFeature}${studioSection('home-contact', contactFeature)}${studioSectionStart}
  `;
}

function membershipCards(memberships = []) {
  if (!memberships.length) return '';
  const month = new Intl.DateTimeFormat('en-GB', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });

  return `<ul class="membership-list" role="list">${memberships.map(({ name, abbreviation, grade, chapter, since, website, description, logo, cardDetails }) => {
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(since)) {
      throw new Error(`Membership start dates require YYYY-MM: ${name}`);
    }
    const title = abbreviation ? `${name} (${abbreviation})` : name;
    const start = month.format(new Date(`${since}-01T00:00:00Z`));
    const descriptions = description ? [description] : [cardDetails?.organisation, cardDetails?.role].filter(Boolean);
    return `<li class="membership-card">
      ${image(logo, { decorative: true })}
      <div class="membership-details">
        <h3>${escape(title)}</h3>
        <p class="membership-grade">${escape(grade)}</p>
        ${chapter ? `<p class="membership-meta">${escape(chapter)}</p>` : ''}
        <p class="membership-meta">Since <time datetime="${since}">${escape(start)}</time></p>
        ${descriptions.map(text => `<p class="membership-description">${escape(text)}</p>`).join('\n        ')}
        ${action(website, 'Official website', 'action-link membership-link', `for ${abbreviation || name}`)}
      </div>
    </li>`;
  }).join('')}</ul>`;
}

function aboutPage(data, background) {
  const portrait = image(data.aboutPortrait || data.portrait, {
    eager: true, sizes: '(max-width: 700px) min(100vw - 2.5rem, 90vw), min(56.7vw, 731px)',
  });
  const profiles = identityProfiles(data);
  const profilePdf = data.contact.cv;
  if (profilePdf && (!profilePdf.startsWith('/') || !/\.pdf$/i.test(profilePdf))) throw new Error('Profile requires a local PDF path');
  const memberships = section('memberships', 'Memberships & Affiliations', membershipCards(data.memberships));
  return `<div class="profile-page">
    <div class="about-opening${portrait ? ' about-opening-with-portrait" data-header-surface="about' : ''}">
      <header class="about-hero container${portrait ? ' about-hero-with-portrait' : ''}">
        <div class="about-hero-copy">
          <div class="about-hero-heading">
            <p class="eyebrow">About</p>
            <h1>${escape(data.name)}</h1>
          </div>
          ${data.biography.length ? `<div class="about-biography">${paragraphs(data.biography, glossary)}</div>` : ''}
          ${profiles.length || profilePdf ? `<nav class="identity-links" aria-label="Profile links">${profiles.map(link =>
            `<a class="action-link" href="${safeLink(link.url)}" rel="me">${escape(link.label)}</a>`).join(' ')}
            ${profilePdf ? `<a class="action-link icon-label" href="${safeLink(profilePdf)}" download>Download profile (PDF)${icon('download-simple')}</a>` : ''}
          </nav>` : ''}
        </div>
        ${portrait}
      </header>
    </div>
    ${background.length || memberships ? `<div class="container about-continuation">${background.length ? `<nav class="about-jumps" aria-label="On this page"><ul>
      ${background.map(([id, title]) => `<li>${action('#' + id, title, 'action-link', '', sectionIcons[id])}</li>`).join('')}
    </ul></nav>` : ''}
    <div class="about-records">${background.map(([id, title, body]) => studioSection(id, section(id, title, body))).join('')}${studioSection('memberships', memberships)}${studioSectionStart}</div></div>` : ''}
  </div>`;
}

function certificateDialog(courses = []) {
  if (!courses.some(course => course.certificateUrl && course.certificatePreview)) return '';
  return `<dialog class="certificate-dialog" aria-labelledby="certificate-dialog-title">
      <div class="certificate-dialog-header">
        <h2 id="certificate-dialog-title">Certificate preview</h2>
        <form method="dialog"><button type="submit" autofocus>Close</button></form>
      </div>
      <p class="meta">Excerpt from the issuer’s document</p>
      <div class="certificate-tools" role="group" aria-label="Zoom controls">
        <button type="button" data-certificate-zoom-out aria-label="Zoom out">${icon('minus')}</button>
        <output class="certificate-zoom-level" data-certificate-level aria-live="off">100%</output>
        <button type="button" data-certificate-zoom-in aria-label="Zoom in">${icon('plus')}</button>
        <button type="button" data-certificate-fit>Fit to view</button>
      </div>
      <div class="certificate-dialog-content"></div>
    </dialog>`;
}

function languageList(languages = [], scoresUpdated) {
  if (!languages.length) return '';
  const hasScores = languages.some(language => Number.isInteger(language.duolingoScore));
  const groups = [
    ['spoken', 'Languages I speak', languages.filter(language => !language.learning)],
    ['learning', 'Languages I’m learning', languages.filter(language => language.learning)],
  ];
  return `<div class="language-groups">${groups.filter(([, , entries]) => entries.length).map(([id, title, entries]) =>
    `<div class="language-group language-group-${id}">
      <h3 id="languages-${id}">${title}</h3>
      <dl class="language-list">${entries.map(language => `<div${language.id ? ` id="language-${escape(language.id)}"` : ''}>
        <dt>${escape(language.name)}</dt>
        <dd>${escape(language.description)}
          ${Number.isInteger(language.duolingoScore) ? `<span class="language-score">Duolingo score <strong>${language.duolingoScore}</strong></span>` : ''}
          ${language.certificateUrl ? action(language.certificateUrl, 'View credential', 'action-link', `for ${language.name}`, 'certificate') : ''}
        </dd>
      </div>`).join('')}</dl>
    </div>`).join('')}</div>
  ${hasScores && scoresUpdated ? `<p class="meta language-score-source">Duolingo scores shared on LinkedIn, updated ${publicationDate(scoresUpdated)}.</p>` : ''}`;
}

function educationRecord(education) {
  const groups = new Map();
  for (const item of education) {
    const key = item.institution || item;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.values()].map(items => {
    if (items.length === 1) return chronology(items, { renderText: glossary });
    const stages = [...items].sort((left, right) => Number(Boolean(left.current)) - Number(Boolean(right.current)));
    return `<div class="education-school">
      <h3>${escape(items[0].institution)}</h3>
      <div class="education-school-stages">
        ${chronology(stages, { renderText: glossary, heading: 'h4', showInstitution: false })}
      </div>
    </div>`;
  }).join('');
}

function eventMark(item) {
  return item.eventLogo ? `<div class="work-event-mark" aria-hidden="true">${image(item.eventLogo, {
    sizes: '(max-width: 700px) 100px, 175px', decorative: true,
  })}</div>` : '';
}

function eventSpread(item, photo = item.image) {
  const destination = safeLink(`/work/${item.slug}/`);
  const artwork = photo || item.eventLogo;
  const summary = item.body?.[0] || item.sections?.[0]?.paragraphs?.[0] || item.description;
  return `<section class="work-event-spread" id="spread-${item.slug}" data-event="${item.slug}" data-motion-route="${destination}" aria-label="${escape(item.title)}" hidden>
    <div class="work-event-spread-body">
    ${artwork ? `<div class="work-event-artwork${photo ? '' : ' work-event-mark'}">${image(artwork, {
      sizes: '(max-width: 700px) 90vw, 440px', decorative: !photo,
    })}</div>` : ''}
    <div class="work-event-summary">
      ${photo && item.eventLogo ? eventMark(item) : ''}
      ${paragraphs([summary], glossary)}
      ${action(destination + '?from=summary', 'Read full write-up', 'button-link', `about ${item.title}`)}
    </div>
    </div>
  </section>`;
}

function workEvent(item) {
  if (!hasDetail(item)) return projectEntry(item, { heading: 'h3', actionLabel: 'Read more' });
  const titleId = `event-${item.slug}`;
  const destination = safeLink(`/work/${item.slug}/`);
  const metadata = [escape(item.category), publicationDate(item.date)].filter(Boolean).join(' · ');
  return `<article class="work-event" data-event="${escape(item.slug)}" data-motion-route="${destination}">
    <a class="work-event-link" href="${destination}" data-event-toggle="spread-${item.slug}" aria-labelledby="${titleId} ${titleId}-action">
      <div class="work-event-copy">
        ${metadata ? `<p class="meta">${metadata}</p>` : ''}
        <h3 id="${titleId}">${escape(item.title)}</h3>
        <p class="work-event-description">${escape(item.description)}</p>
        <span class="work-event-action"><span id="${titleId}-action" data-event-toggle-label>Read event summary</span>${icon('caret-down', 'work-event-caret')}</span>
      </div>
      ${eventMark(item)}
    </a>
  </article>${eventSpread(item)}`;
}

function experienceIndex(items) {
  const entries = items.filter(item => hasDetail(item) || item.url);
  if (!entries.length) return '';

  return `<nav class="experience-index" aria-labelledby="experience-index-title">
    <h2 id="experience-index-title">Experience index</h2>
    <ul>
      ${entries.map(item => {
        const destination = hasDetail(item) ? `/work/${item.slug}/` : item.url;
        const topic = escape(item.indexTopic || item.category?.split(' · ')[0]);
        const date = publicationDate(item.date);
        return `<li><a href="${safeLink(destination)}">
          <span>${escape(item.showcaseLabel || item.title)}</span>
          ${topic || date ? `<span class="meta">${topic ? `<span class="experience-index-topic">${topic}</span>` : ''}${date ? `<span>${date}</span>` : ''}</span>` : ''}
          ${icon('arrow-right', 'experience-index-arrow')}
        </a></li>`;
      }).join('')}
    </ul>
  </nav>`;
}

function workIndex(items, label, introduction, evidence, records, viewer) {
  const feature = items.find(item => item.selected && item.image)
    || items.find(item => item.selected)
    || items[0];
  const remaining = items.filter(item => item !== feature);
  const events = remaining.filter(item => item.kind === 'event' || (!item.selected && !hasDetail(item)));
  const leap = events.find(item => item.slug === 'leap-riyadh');
  const experiences = remaining.filter(item => !events.includes(item));
  const sections = [
    ['experiences', 'Selected experiences', experiences],
    ['events', 'Events & conferences', events],
  ].filter(([, , entries]) => entries.length);
  const jumps = [
    ...(evidence ? [['evidence', 'Evidence map']] : []),
    ...sections,
    ...records,
  ];
  const featureSpreads = feature?.kind === 'event' && hasDetail(feature);
  const eventRows = [];
  const eventOrder = leap ? [leap, ...events.filter(item => item !== leap)] : events;
  for (let index = 0; index < eventOrder.length; index += 2) {
    eventRows.push(`<div class="work-event-row">${eventOrder.slice(index, index + 2).map(workEvent).join('')}</div>`);
  }

  return `<div class="work-page">
    <header class="work-heading">
      <div class="work-heading-copy">
        <h1>${escape(label)}</h1>
        ${introduction ? `<p class="lead">${escape(introduction)}</p>` : ''}
      </div>
      ${jumps.length ? `<nav class="work-jumps" aria-label="On this page">${jumps.map(([id, title]) =>
        action('#' + id, title, 'action-link', '', sectionIcons[id])).join('')}</nav>` : ''}
    </header>
    ${studioSection('work-index', experienceIndex(items))}
    ${studioSection('work-lead', feature ? `<div class="work-lead" data-header-surface${feature.slug === 'unesco-ai-forum' ? ' id="event-unesco"' : ''}${featureSpreads ? ` data-feature-spread="spread-${feature.slug}"` : ''}>
      ${projectEntry(feature, { featured: true, eagerImage: true, actionLabel: featureSpreads ? 'Read event summary' : 'Read more' })}
      ${featureSpreads ? eventSpread(feature, feature.homeImage ?? feature.image) : ''}
    </div>` : '')}
    ${studioSection('evidence', evidence)}
    ${sections.map(([id, title, entries]) => studioSection(id, `<section class="work-section work-${id}" id="${id}" aria-labelledby="work-${id}-title" tabindex="-1" data-share-section data-header-surface>
      ${sharedHeading(id, title, { headingId: `work-${id}-title` })}
      <div class="work-entries">${id === 'events' ? eventRows.join('') : entries.map(item => projectEntry(item, {
        heading: 'h3', featured: Boolean(item.image), showSummary: true, actionLabel: 'Read more',
      })).join('')}</div>
    </section>`)).join('')}
    ${records.map(([id, title, body]) => studioSection(id, section(id, title, body, { share: id === 'courses' }))).join('')}
    ${studioSectionStart}${viewer}
  </div>`;
}

function relatedExperience(item, detailed) {
  const related = detailed.find(entry => entry.slug === item.related.slug && entry !== item);
  if (!related) throw new Error(`Invalid related experience for ${item.slug}`);
  return `<aside class="related-experience" data-event="${escape(related.slug)}" aria-label="Read next">
    <a href="${safeLink(`/work/${related.slug}/`)}">
      ${related.eventLogo ? eventMark(related) : ''}
      <div><span class="eyebrow">Read next</span><h2>${escape(related.title)}</h2>
        <p>${escape(item.related.note)}</p></div>
      ${icon('arrow-right', 'arrow')}
    </a>
  </aside>`;
}

function collectionPages(add, data, items, path, label, { evidence = '', records = [], renderProse = glossary, publishedInsights = new Map() } = {}) {
  if (!items.length && !records.length) return;
  const slugs = new Set();
  for (const item of items) {
    if (typeof item.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug) || slugs.has(item.slug)) {
      throw new Error('Invalid or duplicate content slug');
    }
    slugs.add(item.slug);
  }
  const isWriting = path === 'writing';
  const detailed = items.filter(hasDetail);
  for (const [index, item] of detailed.entries()) {
    const journeyImage = data.journey?.milestones?.find(milestone => milestone.record === `${path}:${item.slug}`)?.image;
    const socialImage = item.socialImage || item.image || journeyImage;
    const metadata = [escape(item.category), publicationDate(item.date)].filter(Boolean).join(' · ');
    const hasCover = isWriting && item.image && item.image.height > item.image.width;
    const isWorkEvent = !isWriting && item.kind === 'event';
    const featuredReport = isWorkEvent && item.selected;
    const sources = item.sources?.length
      ? `<section class="article-section" id="sources" data-share-section tabindex="-1" aria-labelledby="sources-title">${sharedHeading('sources', 'Sources')}<ul>${item.sources.map(source =>
        `<li><a href="${safeLink(source.url)}">${escape(source.label)}</a></li>`).join('')}</ul></section>` : '';
    const renderText = isWriting ? escape : glossary;
    const parts = (item.sections || []).map(part => `<section class="article-section"><h2>${escape(part.title)}</h2>${paragraphs(part.paragraphs, isWriting ? escape : renderProse)}</section>`).join('');
    const photoReference = !isWriting && item.image?.caption ? item.photoReference : null;
    const photo = image(item.image, { eager: true, sizes: hasCover ? '(max-width: 650px) 190px, 240px' : '(max-width: 760px) 92vw, 640px', photoReference });
    const headline = `<h1>${escape(item.title)}</h1><p class="lead">${renderText(item.description)}</p>`;
    const mark = isWorkEvent ? eventMark(item) : '';
    const opening = isWriting
      ? `<header class="page-heading article-heading">${metadata ? `<p class="eyebrow">${metadata}</p>` : ''}${headline}</header>${photo}`
      : `<header class="experience-opening${photo ? ' experience-opening-with-photo' : ''}" data-event="${escape(item.slug)}">
        ${photo}
        <div class="experience-opening-copy">
          ${mark || metadata ? `<div class="experience-identity">${mark}${metadata ? `<p class="meta">${metadata}</p>` : ''}</div>` : ''}
          <h1>${escape(item.title)}</h1>
          ${item.question ? `<p class="experience-question">${escape(item.question)}</p>` : ''}
          <p class="lead">${renderText(item.description)}</p>
        </div>
      </header>`;
    const insight = publishedInsights.get(item.relatedInsight);
    const neighbours = isWriting ? [
      [detailed[index - 1], 'Previous article'],
      [detailed[index + 1], 'Next article'],
    ].filter(([entry]) => entry) : [];
    add(`/${path}/${item.slug}/`, item.title, item.seoDescription || item.description, `
      <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/${path}/${isWorkEvent && !featuredReport ? '#events' : ''}"${isWorkEvent ? ` data-event-return="spread-${item.slug}"` : ''}>${icon('arrow-left', 'arrow arrow-left')}<span>${isWriting ? 'All writing' : isWorkEvent && !featuredReport ? 'All events' : 'All experiences'}</span></a></nav>
      <article class="detail${hasCover ? ' detail-with-cover' : ''}${isWriting ? '' : ' work-detail'}" data-motion-route="/${path}/${item.slug}/">
        ${opening}
        <div class="reading article-body">${paragraphs(item.body, renderText)}
          ${photoReference ? `<p class="photo-reference"><a href="#photo-1">${escape(photoReference.label)} <span>(Photo 1)</span></a></p>` : ''}
          ${parts && !isWriting ? `<div class="work-detail-parts">${parts}</div>` : parts}
          ${item.url ? action(item.url, 'View supporting material') : ''}${sources}
          ${insight ? `<section class="article-section"><h2>Related reading</h2>${action(insightPath(insight), insight.title)}</section>` : ''}
        </div>
        ${!isWriting && item.related ? relatedExperience(item, detailed) : ''}
        ${neighbours.length ? `<nav class="article-nav" aria-label="More writing">${neighbours.map(([entry, direction]) =>
          `<div><span class="eyebrow">${direction}</span>${action(`/${path}/${entry.slug}/`, entry.title)}</div>`).join('')}</nav>` : ''}
      </article>`, { type: 'article', socialImage, title: item.seoTitle && `${item.seoTitle} | ${data.name}` });
  }

  const introduction = data[`${path}Introduction`];
  const description = data.seo[path] || `${label} by ${data.name}.`;
  if (!isWriting) {
    add('/work/', label, description, workIndex(items, label, introduction, evidence, records, certificateDialog(data.courses)));
    return;
  }

  const featured = items.find(item => item.selected);
  const remaining = items.filter(item => item !== featured);
  add(`/${path}/`, label, description, `
    <header class="page-heading index-heading"><h1>${label}</h1>
      ${introduction ? `<p class="lead">${escape(introduction)}</p>` : ''}
    </header>
    ${featured ? projectEntry(featured, { collection: path, featured: true }) : ''}
    ${remaining.length ? `<div class="project-index${isWriting ? ' writing-index' : ''}">
      ${remaining.map(item => projectEntry(item, { collection: path })).join('')}
    </div>` : ''}
  `);
}

function insightLinks(value, renderText, published) {
  if (!Array.isArray(value)) return renderText(value);
  return value.map(part => {
    if (typeof part === 'string') return renderText(part);
    return published?.has(part.url) ? `<a href="${safeLink(part.url)}">${escape(part.text)}</a>` : renderText(part.text);
  }).join('');
}

export function createPages(data, { insightsPreview = false } = {}) {
  const pages = [];
  function add(path, label, description, body, metadata = {}) {
    pages.push({ path, label, description, body, ...metadata });
  }
  const publishedInsights = new Map((data.insights || []).filter(article => article.status === 'published')
    .map(article => [article.slug, article]));
  const published = new Set([...publishedInsights.values()].map(insightPath));
  const renderProse = text => insightLinks(text, glossary, published);
  const novel = findNovel(data.writing);
  const records = portfolioRecords(data, novel);
  const journey = journeyPage(data, records, renderProse);
  const education = educationRecord(data.education);
  const background = [
    ['education', 'Education', education && education + (journey ? action('/journey/', 'Explore my journey', 'action-link education-journey') : '')],
    ['experience', 'Experience highlight', data.experience.length
      ? chronology(data.experience.slice(0, 1)) + (data.projects.length ? action('/work/', 'Browse all experiences') : '') : ''],
    ['languages', 'Languages', languageList(data.languages, data.duolingoScoresUpdated)],
    ['achievements', 'Achievements', chronology(data.achievements)],
    ['interests', 'Interests', paragraphs(data.interests, renderProse)],
  ].filter(([, , body]) => body);
  const hasAbout = data.biography.length || background.length || data.memberships?.length || data.contact.cv;
  const authorPath = hasAbout ? '/about/' : '/';
  const insights = createInsights(data, { preview: insightsPreview, authorPath });
  const readingLinks = insightEntryLinks(insights.map(page => page.path));
  const insightPages = readingLinks ? `<section class="home-section home-insights container" aria-labelledby="home-insights-title">
    <h2 id="home-insights-title">Insights</h2>
    ${readingLinks}
  </section>` : '';
  const contact = data.contact;
  const hasContact = contact.email || contact.phone || contact.links.length || contact.formEndpoint;
  const selected = data.projects.filter(item => item.selected);

  add('/', 'Home', data.seo.description, homePage(data, { hasAbout, hasContact, selected, insightPages }),
    { authorPath, sitemapImage: data.portrait?.src });
  if (hasAbout) {
    add('/about/', 'About', data.seo.about || `Background, education and interests of ${data.name}.`, aboutPage(data, background),
      { sitemapImage: (data.aboutPortrait || data.portrait)?.src });
  }
  if (journey) add('/journey/', 'Journey', data.seo.journey || `Education, work and milestones in ${data.name}’s journey.`, journey,
    { title: `Education & Milestones | ${data.name}` });
  const workRecords = [
    ['courses', 'Independent courses', chronology(data.courses || [], { detailLabel: 'Course details', renderText: glossary })],
    ['capabilities', 'Capabilities', capabilitiesCards(data.capabilities, records)],
  ].filter(([, , body]) => body);
  collectionPages(add, data, data.projects, 'work', 'Experiences', {
    evidence: evidenceMap(records), records: workRecords, renderProse, publishedInsights,
  });
  pages.push(...insights);
  if (novel) {
    pages.push({
      path: novelPath, label: novel.title, description: novel.seoDescription || novel.description,
      body: novelContent(novel, data.name), layout: 'novel', type: 'book', socialImage: novel.socialImage || novel.image, authorPath,
    }, { path: oldNovelPath, label: novel.title, body: '', redirect: novelPath });
  } else {
    collectionPages(add, data, data.writing, 'writing', 'Writing');
  }
  if (hasContact) {
    add('/contact/', 'Contact', data.seo.contact || `Contact ${data.name}.`, contactPage(contact, data.name));
  }
  if (data.now) {
    pages.push({ path: '/now/', label: 'Now', body: '', redirect: '/#now' });
  }
  return pages;
}
