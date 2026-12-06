import {
  action, escape, glossary, hasDetail, icon, image, paragraphs,
  publicationDate, safeLink, sharedHeading,
} from './components.mjs';

const topics = [
  ['technology', 'Technology', 'cpu'],
  ['business', 'Business', 'chart-line-up'],
  ['aviation', 'Aviation', 'airplane-tilt'],
  ['communication', 'Communication', 'chats-circle'],
];

export const portfolioAssets = `<link rel="stylesheet" href="/portfolio-features.css?v=viewer-controls">
  <script src="/portfolio-features.js?v=native-mobile" type="module"></script>`;

export const sectionLinkDialog = `<dialog class="section-link-dialog" aria-labelledby="section-link-title">
    <form method="dialog">
      <h2 id="section-link-title">Share this section</h2>
      <label for="section-link-url">Copy this address</label>
      <input id="section-link-url" type="text" readonly>
      <button class="button-link" type="submit">Done</button>
    </form>
  </dialog>`;

export function portfolioRecords(data, novel) {
  const records = new Map();
  for (const [type, items] of [
    ['work', data.projects], ['course', data.courses || []], ['education', data.education], ['writing', data.writing],
  ]) {
    for (const item of items) {
      const id = item.id || item.slug;
      if (!id) continue;
      const key = `${type}:${id}`;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || records.has(key)) throw new Error(`Invalid or duplicate record: ${key}`);
      const destination = type === 'course' ? `/work/#${id}` : type === 'education' ? `/about/#${id}`
        : item === novel ? '/writing/#excerpt'
        : hasDetail(item) ? `/${type}/${id}/`
        : item.url || `/${type}/`;
      const description = item === novel ? data.writingPractice || item.description
        : item.description || item.details?.[0];
      records.set(key, {
        ...item, id, type, destination, description,
        context: item.institution || item.category || '',
        label: item.evidence?.label || item.title,
      });
    }
  }
  return records;
}

export function recordLink(record) {
  const label = { work: 'Read the write-up', writing: 'Explore the writing', course: 'View course details', education: 'See my education' }[record.type];
  return action(record.destination, label, 'action-link', `for ${record.title}`);
}

function evidenceSummary(record, topicLabels) {
  const metadata = [record.type === 'course' ? escape(record.institution) : '', publicationDate(record.date)].filter(Boolean).join(' · ');
  const subjects = record.evidence.topics.map(topic => escape(topicLabels.get(topic))).join(' / ');
  return `<p class="eyebrow">${subjects} · ${record.type === 'course' ? 'Credential' : escape(record.kind === 'event' ? 'Event' : record.context || 'Experience')}</p>
    <h3>${escape(record.title)}</h3>
    ${metadata ? `<p class="meta">${metadata}</p>` : ''}
    ${record.workSummary || record.description ? `<p class="evidence-summary">${escape(record.workSummary || record.description)}</p>` : ''}
    <div class="evidence-record-links">
      ${recordLink(record)}
      ${record.certificateUrl ? action(record.certificateUrl, 'View certificate', 'action-link', `for ${record.title}`, 'certificate') : ''}
    </div>`;
}

export function evidenceMap(records) {
  const items = [...records.values()].filter(record => record.evidence?.topics?.length);
  if (!items.length) return '';
  const topicLabels = new Map(topics);
  for (const item of items) {
    if (item.evidence.topics.some(topic => !topicLabels.has(topic))) throw new Error(`Unknown topic on ${item.title}`);
  }
  const first = items[0];
  const available = topics.filter(([topic]) => items.some(item => item.evidence.topics.includes(topic)));
  const button = ([topic, label, symbol]) => `<button class="icon-label" type="button" data-evidence-filter="${topic}" aria-pressed="${topic === 'all'}">${icon(symbol)}${label}</button>`;
  return `<section class="evidence-section" id="evidence" aria-labelledby="evidence-title" tabindex="-1" data-share-section data-header-surface>
    ${sharedHeading('evidence', 'Evidence map', { share: true })}
    <div class="evidence-filters" data-evidence-filters role="group" aria-label="Filter by subject" hidden>
      ${[['all', 'All subjects', 'squares-four'], ...available].map(button).join('')}
    </div>
    <div class="evidence-board">
      <div class="evidence-map" role="group" aria-label="Courses, events and projects by subject">
        ${available.map(([topic, title]) => {
          const branch = items.filter(item => item.evidence.topics[0] === topic);
          return branch.length ? `<div class="evidence-branch" data-evidence-branch="${topic}">
            <h3 id="evidence-${topic}">${title}</h3>
            <ul>${branch.map(item => `<li><a href="${safeLink(item.destination)}" data-evidence-node="${item.type}:${item.id}" data-evidence-topics="${item.evidence.topics.join(' ')}">${escape(item.label)}</a></li>`).join('')}</ul>
          </div>` : '';
        }).join('')}
      </div>
      <article class="evidence-selection" data-evidence-selection aria-live="polite" tabindex="-1">
        ${evidenceSummary(first, topicLabels)}
      </article>
    </div>
    ${items.map(item => `<template data-evidence-record="${item.type}:${item.id}">${evidenceSummary(item, topicLabels)}</template>`).join('')}
  </section>`;
}

export function capabilitiesCards(capabilities = [], records) {
  return capabilities.map(capability => {
    const evidence = capability.records.map(key => records.get(key)).filter(Boolean);
    if (!evidence.length) return '';
    const [example, ...related] = evidence;
    return `<article class="capability">
      <div>
        <h3${capability.id ? ` id="capability-${escape(capability.id)}"` : ''}>${escape(capability.title)}</h3>
        <p>${glossary(capability.summary || capability.application)}</p>
      </div>
      <div class="capability-example">
        ${action(example.destination, example.label, 'button-link')}
        ${related.length ? `<ul class="capability-evidence" aria-label="Related work and credentials">${related.map(record =>
          `<li>${action(record.destination, record.label)}</li>`).join('')}</ul>` : ''}
      </div>
    </article>`;
  }).join('');
}
