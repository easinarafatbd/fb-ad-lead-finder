// The public pages and what search engines see for each: title, description, canonical link, share image and
// structured data. Used twice: at build time (scripts/prerender.mjs writes each page as plain HTML with these
// tags) and in the browser (SeoTracker updates them when the visitor moves between pages).
// docs/marketing/STORY-AND-SEO.md explains the keywords chosen for each page.

export const SITE = 'https://specter.monster';
export const BRAND = 'FB Lead Finder';
const OG_IMAGE = `${SITE}/landing/leads.jpg`;

// the same facts as /llms.txt (server/src/llms.js) — AI assistants quote these, so keep both true and in step
export const DEFINITION =
  'FB Lead Finder is a web app that finds businesses running Facebook and Instagram ads right now — by keyword and country, from the public Meta Ad Library — and gives you the phone, WhatsApp, email and website each business publishes on its Facebook Page.';

export const FACTS = [
  ['What it does', 'Turns the Meta Ad Library into a contact list of active advertisers.'],
  ['Who it is for', 'Marketing agencies, web designers, freelancers and B2B sales teams.'],
  ['Where contacts come from', "Each business's own public Facebook Page — nothing guessed or bought."],
  ['Countries', 'Every country the Meta Ad Library covers.'],
  ['Export', 'CSV on every plan; Excel and Google Sheets on paid plans.'],
  ['Pricing', '1 credit = 1 Page read. Free credits to start; unread pages cost nothing.'],
];

export const FAQ = [
  ['What is FB Lead Finder?', DEFINITION],
  ['Who is FB Lead Finder for?', 'People who sell to businesses: marketing and advertising agencies, web designers and developers, freelancers, and B2B sales teams who want leads that are actively spending on ads.'],
  ['What is 1 credit?', 'One Facebook Page read for you. A page that cannot be read costs nothing, and collecting the ads themselves is free.'],
  ['Where do the contacts come from?', 'From the public Facebook Page of each business: the phone, WhatsApp, email and website the business itself publishes. We do not guess or buy contact data.'],
  ['Do I need to install anything?', 'Just a small Chrome extension. It collects the advertisers from the Meta Ad Library in the background while you keep working; reading their Facebook Pages for contacts happens on our servers.'],
  ['Which countries work?', 'Every country the Meta Ad Library covers. You choose the country for each search.'],
  ['Can I export my leads?', 'Yes — CSV on every plan, Excel and a live Google Sheet on the paid plans.'],
  ['Do unused credits expire?', 'Plan credits are added every period. Credits you buy as a pack stay on your account.'],
  ['Can I cancel any time?', 'Yes. Your plan simply does not renew, and your leads stay in your account.'],
  ['Is FB Lead Finder affiliated with Meta?', 'No. FB Lead Finder is independent and not affiliated with, endorsed or sponsored by Meta Platforms, Inc. It works with the ads Meta shows publicly in its Ad Library.'],
];

const app = {
  '@type': 'SoftwareApplication',
  '@id': `${SITE}/#app`,
  name: BRAND,
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  url: `${SITE}/`,
  image: OG_IMAGE,
  description: DEFINITION,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: 'Free starter credits. No card required. Paid plans and credit packs at /pricing.', url: `${SITE}/pricing` },
  isAccessibleForFree: true,
  featureList: [
    'Find businesses running Facebook and Instagram ads by keyword and country',
    'Phone, WhatsApp, email and website from each business’s public Facebook Page',
    'Days advertising, number of ads, ad text, formats and offers per lead',
    'Filters by contact type, category, followers and website type',
    'Export to CSV, Excel and Google Sheets',
    'Background searches with email and phone notifications',
  ],
  audience: { '@type': 'BusinessAudience', audienceType: 'Marketing agencies, web designers, freelancers and B2B sales teams' },
};
const org = {
  '@type': 'Organization',
  '@id': `${SITE}/#org`,
  name: BRAND,
  url: `${SITE}/`,
  logo: `${SITE}/favicon.png`,
  description: 'Independent lead-generation software for people who sell to businesses. Not affiliated with Meta Platforms, Inc.',
};
const site = { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: BRAND, inLanguage: 'en', publisher: { '@id': `${SITE}/#org` } };
const faqLd = { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
const crumbs = (name, path) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
    { '@type': 'ListItem', position: 2, name, item: `${SITE}${path}` },
  ],
});

/** path → page. `index: false` keeps a page out of Google and the sitemap (it is still pre-rendered). */
export const PAGES = {
  '/': {
    title: 'FB Lead Finder — Find Businesses Running Facebook Ads, with Contacts',
    description: 'Type a keyword, get every business running Facebook & Instagram ads for it — with the phone, WhatsApp, email and website they publish. Export to Excel or Google Sheets.',
    priority: '1.0',
    changefreq: 'weekly',
    jsonLd: [org, site, app, faqLd],
  },
  '/pricing': {
    title: 'Pricing — FB Lead Finder | Meta Ad Library Leads',
    description: 'Simple credit pricing: 1 credit = 1 Facebook Page read. Free credits to start, no card needed. Unread pages are free and collecting ads is always free.',
    priority: '0.9',
    changefreq: 'weekly',
    jsonLd: [org, app, faqLd, crumbs('Pricing', '/pricing')],
  },
  '/signup': {
    title: 'Create a Free Account — FB Lead Finder',
    description: 'Start free — no card needed. Find businesses advertising on Facebook and Instagram right now, with their phone, WhatsApp and email.',
    priority: '0.7',
    changefreq: 'monthly',
    jsonLd: [org, crumbs('Sign up', '/signup')],
  },
  '/login': {
    title: 'Log In — FB Lead Finder',
    description: 'Log in to FB Lead Finder to see your searches, leads and exports.',
    priority: '0.4',
    changefreq: 'yearly',
    jsonLd: [org],
  },
  '/contact': {
    title: 'Contact — FB Lead Finder',
    description: 'Get help with FB Lead Finder: support, billing and refunds. We read every message.',
    priority: '0.4',
    changefreq: 'yearly',
    jsonLd: [org, crumbs('Contact', '/contact')],
  },
  '/terms': {
    title: 'Terms of Service — FB Lead Finder',
    description: 'The terms for using FB Lead Finder: accounts, credits (1 credit = 1 page read), plans, cancellation and fair use.',
    priority: '0.3',
    changefreq: 'yearly',
    jsonLd: [org, crumbs('Terms of service', '/terms')],
  },
  '/refund': {
    title: 'Refund Policy — FB Lead Finder',
    description: 'Not happy with a paid plan? Ask within 14 days of the payment for a full refund. Cancel any time.',
    priority: '0.3',
    changefreq: 'yearly',
    jsonLd: [org, crumbs('Refund policy', '/refund')],
  },
  '/forgot': { title: 'Reset Your Password — FB Lead Finder', description: 'Get a link to choose a new password.', index: false },
};

export const pageFor = (path) => PAGES[path.replace(/\/+$/, '') || '/'] || null;
export const canonicalOf = (path) => `${SITE}${path === '/' ? '/' : path.replace(/\/+$/, '')}`;
