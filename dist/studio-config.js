export const studioPages = {
  '/': {
    label: 'Home',
    text: {
      descriptor: ['Label above your name', '.home-opening .eyebrow'],
      introduction: ['Introduction', '.home-opening .lead', 'paragraphs'],
      background: ['Background heading', '#profile-title'],
      profile: ['Background copy', '.home-profile-story .reading', 'paragraphs'],
      work: ['Selected experiences heading', '#home-work-title'],
    },
    images: {
      portrait: ['Homepage portrait', '.home-opening figure img'],
      featured: ['Selected experience photo', '.home-work .featured-project img'],
    },
    sections: {
      background: ['Background', '#background'],
      'selected-work': ['Selected experiences', '#selected-work'],
      'home-contact': ['Get in touch', '.home-contact'],
    },
  },
  '/about/': {
    label: 'About',
    text: {
      biography: ['Biography', '.about-biography', 'paragraphs'],
    },
    images: {
      portrait: ['About portrait', '.about-hero figure img'],
    },
    sections: {
      education: ['Education', '#education'],
      experience: ['Experience highlight', '#experience'],
      languages: ['Languages', '#languages'],
      achievements: ['Achievements', '#achievements'],
      interests: ['Interests', '#interests'],
      memberships: ['Memberships & affiliations', '#memberships'],
    },
  },
  '/journey/': {
    label: 'Journey',
    text: {
      introduction: ['Introduction', '.journey-lead'],
      heading: ['Looking ahead heading', '.journey-future h3'],
      direction: ['Looking ahead copy', '.journey-future div > p'],
    },
    images: {
      hero: ['Journey cover', '.journey-hero-art img', 'decorative'],
    },
    sections: {
      'in-progress': ['In progress', '#in-progress'],
      'looking-ahead': ['Looking ahead', '#looking-ahead'],
    },
  },
  '/work/': {
    label: 'Experiences',
    text: {
      title: ['Page heading', '.work-heading-copy h1'],
      introduction: ['Introduction', '.work-heading-copy .lead'],
      featured: ['Featured experience description', '.work-lead .feature-copy > p:not(.meta):not(.project-summary)'],
    },
    images: {
      featured: ['Featured experience photo', '.work-lead .featured-project img'],
    },
    sections: {
      'work-index': ['Experience index', '.experience-index'],
      'work-lead': ['Featured experience', '.work-lead'],
      evidence: ['Evidence map', '#evidence'],
      experiences: ['Selected experiences', '#experiences'],
      events: ['Events & conferences', '#events'],
      courses: ['Independent courses', '#courses'],
      capabilities: ['Capabilities', '#capabilities'],
    },
  },
  '/contact/': {
    label: 'Contact',
    text: {
      title: ['Page heading', '.contact-intro h1 > span'],
      accent: ['Page heading emphasis', '.contact-intro h1 em'],
      introduction: ['Introduction', '.contact-intro .lead'],
      form: ['Form heading', '#contact-form-title > span'],
      'form-accent': ['Form heading emphasis', '#contact-form-title em'],
    },
    images: {},
    sections: {},
  },
};

export const studioImageLimit = 1000000;
export const studioImageId = /^[0-9a-f]{64}$/;
export const studioTextLimit = 3500;
export const studioPageLimit = 12;
export const studioPagePath = /^\/pages\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/;

export function isStudioPage(path) {
  return typeof path === 'string' && path.length <= 56 && studioPagePath.test(path);
}

export function studioImageUrl(id) {
  return '/api/studio-image/' + id;
}

export function sectionOrder(original, changes) {
  const ordered = (changes || []).filter(id => original.includes(id));
  return [...ordered, ...original.filter(id => !ordered.includes(id))];
}
