import {
  action, copySectionButton, escape, glossary, icon, image, paragraphs, publicationDate, safeLink,
} from './components.mjs';
import { recordLink } from './portfolio-features.mjs';
import { studioSection, studioSectionStart } from './studio-markup.mjs';

export const journeyAssets = `<link rel="stylesheet" href="/journey.css?v=frame-budget">
  <script src="/journey.js?v=frame-budget" defer></script>`;

function journeyChapters(journey, records) {
  const chapters = new Map();
  for (const milestone of journey.milestones || []) {
    const record = records.get(milestone.record);
    if (!record) continue;

    const date = milestone.date || record.date || '';
    const year = date.match(/\b\d{4}\b/g)?.at(-1) || '';
    if (!chapters.has(year)) {
      const chapter = journey.chapters?.[year];
      chapters.set(year, {
        id: year ? `journey-year-${year}` : 'journey-undated',
        year,
        title: chapter?.title || (year ? `Milestones in ${year}` : 'Undated milestones'),
        entries: [],
      });
    }
    chapters.get(year).entries.push({ ...milestone, id: `milestone-${record.id}`, record, date });
  }
  return [...chapters.values()];
}

function chapterNav(chapters) {
  return `<nav class="journey-chapters" aria-label="Jump to a year">
    <ol>${chapters.map(({ id, year, title }) => `<li>
      <a href="#${id}" data-journey-chapter-link aria-label="${escape(year ? `${year}, ${title}` : title)}">
        <span class="journey-chapter-year">${year || 'Undated'}</span>
      </a>
    </li>`).join('')}</ol>
  </nav>`;
}

function milestonePanel({ record, id, date, logo, preview, icon: milestoneIcon, image: artwork }, chapter, opensChapter) {
  const category = { education: 'Education', course: 'Course' }[record.type] ||
    (record.kind === 'event' ? 'Event' : record.category?.split(' · ')[0] || 'Experience');
  const mark = logo || record.eventLogo;
  const subject = record.type === 'education' ? 'graduation-cap' : record.type === 'course' ? 'notebook' : 'calendar-blank';
  const visual = artwork || record.image;
  const source = artwork ? artwork.source : record.photoReference?.source;
  const credit = visual?.caption && (source
    ? `<a href="${safeLink(source)}">${escape(visual.caption)}</a>`
    : escape(visual.caption));
  return `<li class="journey-stop"${opensChapter ? ` id="${chapter.id}" tabindex="-1"` : ''}>
    <article class="journey-milestone" id="${id}" data-journey-entry data-share-section data-journey-year="${chapter.id}" tabindex="-1" aria-labelledby="${id}-title">
      <div class="journey-visual" data-journey-visual>
        ${visual ? image({ ...visual, caption: '' }, { sizes: '(max-width: 670px) calc(100vw - 40px), 560px' }) : ''}
        ${opensChapter ? `<div class="journey-year-caption">
          ${chapter.year ? `<span>${chapter.year}</span>` : ''}
          <p>${escape(chapter.title)}</p>
        </div>` : ''}
        ${credit ? `<p class="journey-photo-credit">${credit}</p>` : ''}
      </div>
      <div class="journey-entry">
        <div class="journey-entry-copy">
          <p class="journey-entry-meta">${icon(milestoneIcon || subject)}<span>${escape(category)}</span>${date ? `<span>${publicationDate(date)}</span>` : ''}</p>
          <h3 id="${id}-title" class="journey-title">${escape(record.title)}</h3>
          ${record.context && record.context !== category ? `<p class="journey-entry-context">${escape(record.context)}</p>` : ''}
          ${paragraphs([record.description || preview].filter(Boolean), glossary)}
          ${record.subjects?.length ? `<p class="journey-subjects">Subjects included ${escape(new Intl.ListFormat('en-GB').format(record.subjects))}.</p>` : ''}
        </div>
        <div class="journey-entry-footer">
          ${recordLink(record)}
          ${mark ? `<div class="journey-mark" data-event="${record.id}">${image(mark, { sizes: '110px', decorative: true })}</div>` : ''}
        </div>
      </div>
    </article>
  </li>`;
}

function journeyControls(total) {
  if (total < 2) return '';
  return `<div class="journey-controls" data-journey-controls hidden>
    <span class="journey-scroll-hint">Scroll to explore</span>
    <button type="button" class="journey-step" data-journey-step="-1" aria-label="Previous milestone">${icon('arrow-left')}</button>
    <span data-journey-position aria-hidden="true"></span>
    <button type="button" class="journey-step" data-journey-step="1" aria-label="Next milestone">${icon('arrow-right')}</button>
    <p class="visually-hidden" data-journey-announcement role="status"></p>
  </div>`;
}

export function journeyPage(data, records, renderProse = glossary) {
  const journey = data.journey;
  if (!journey) return '';

  const current = (journey.current || []).map(key => records.get(key)).filter(Boolean);
  const chapters = journeyChapters(journey, records);
  if (!current.length && !chapters.length) return '';

  const years = chapters.map(({ year }) => year).filter(Boolean);
  const period = years.length > 1 ? `${years[0]}–${years.at(-1)}` : years[0];
  const total = chapters.reduce((count, chapter) => count + chapter.entries.length, 0);
  return `<div class="journey-page">
    <header class="journey-hero" data-header-surface="dark">
      <picture class="journey-hero-art" aria-hidden="true">
        <source media="(max-width: 660px)" srcset="/images/journey/sandstone-phone.webp">
        <img src="/images/journey/sandstone.webp" alt="" width="1680" height="840" fetchpriority="high" decoding="async">
      </picture>
      <div class="journey-shell journey-hero-inner">
        <div class="journey-intro">
          ${period ? `<p class="journey-period">${period}</p>` : ''}
          <h1>Journey</h1>
          <p class="journey-lead">What I’ve studied, the experiences I’ve had along the way, and where I’m headed next.</p>
          <div class="journey-hero-actions">
            ${chapters.length ? action('#milestones', 'Explore milestones', 'journey-hero-link') : ''}
            ${current.length ? action('#in-progress', 'What I’m doing now', 'journey-hero-now') : ''}
          </div>
        </div>
      </div>
    </header>
    ${chapters.length ? `<section class="journey-history" id="milestones" aria-labelledby="milestones-title" tabindex="-1" data-header-surface data-share-section>
      <div class="journey-shell">
        <div class="journey-stage" data-journey-stage>
          <div class="journey-sticky">
            <div class="journey-heading">
              <h2 id="milestones-title">Milestones</h2>
              <div class="journey-heading-actions">
                ${current.length ? action('#in-progress', 'Present', 'journey-present-link', '– skip the milestones') : ''}
                ${copySectionButton('milestones', 'Milestones')}
              </div>
            </div>
            <div class="journey-toolbar">
              ${chapterNav(chapters)}
              ${journeyControls(total)}
            </div>
            <div class="journey-scroll-line" aria-hidden="true"><span></span></div>
            <div class="journey-window">
              <ol class="journey-track">
                ${chapters.map(chapter => chapter.entries.map((entry, index) => milestonePanel(entry, chapter, index === 0)).join('')).join('')}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>` : ''}
    ${current.length || data.futureDirection ? `<div class="journey-continuation" data-header-surface="dark">
      <div class="journey-shell">
        ${studioSection('in-progress', current.length ? `<section class="journey-current" id="in-progress" aria-labelledby="in-progress-title" tabindex="-1" data-share-section>
          <h2 id="in-progress-title">In progress</h2>
          <div class="journey-current-entries">${current.map(record => `<article>
            <div>
              ${record.date ? `<p class="journey-current-date">${publicationDate(record.date)}</p>` : ''}
              <h3>${glossary(record.title)}</h3>
              ${paragraphs([record.description].filter(Boolean), glossary)}
              ${recordLink(record)}
            </div>
            ${record.type === 'writing' && record.image ? image(record.image, { sizes: '96px' }) : ''}
          </article>`).join('')}</div>
        </section>` : '')}
        ${studioSection('looking-ahead', data.futureDirection ? `<section class="journey-future" id="looking-ahead" aria-labelledby="looking-ahead-title" tabindex="-1" data-share-section>
          <h2 id="looking-ahead-title">Looking ahead</h2>
          <div>
            ${journey.lookingAheadTitle ? `<h3>${escape(journey.lookingAheadTitle)}</h3>` : ''}
            <p>${renderProse(data.futureDirection)}</p>
          </div>
        </section>` : '')}
        ${studioSectionStart}
      </div>
    </div>` : ''}
  </div>`;
}
