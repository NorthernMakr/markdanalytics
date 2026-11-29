import { SECTIONS as CONTENT_SECTIONS } from './sections';

// ---------------------------------------------------------------------------
// Analytics conventions for this site: the allowed values every page and event
// must use. Base.astro checks each page against these at build time, so a page
// that breaks a convention fails the build instead of reaching production.
// Events are checked in the browser outside production (a console warning).
//
// To add a page type, section or event: add it here first, with a comment
// saying what it's for, then use it. That mirrors the practice's change process.
// ---------------------------------------------------------------------------

/** page.type: the template of the page. Lowercase, from this list only. */
export const PAGE_TYPES = [
  'home',               // home page of a site (this blog, the store)
  'article list',       // index of posts
  'article',            // a single post, practice page or news story
  'section front',      // landing page of a section (practice, media home)
  'contact',            // contact page
  'error',              // 404 and other error pages
  'product listing',    // store home lists and catalog
  'product detail',     // single product
  'cart',
  'checkout',           // shipping and payment steps
  'order confirmation',
  'search results',     // site search page on the wiki, store and news site
] as const;

/**
 * page.section: which SITE the page belongs to. Lowercase, from this list only.
 *   wiki  the main site (markdanalytics.ca's own pages; Mark: "it's not really a blog")
 *   shop  the demo store
 *   media the demo news site
 */
export const SECTIONS = ['wiki', 'shop', 'media'] as const;

/**
 * page.subsection: the next level down, optional. Lowercase, from the list for the page's section.
 *   wiki   the area of the site (what used to be the section); from src/config/sections.ts plus the fixed areas
 *   shop   the product category, on product pages only (catalog filters are chosen in the browser, so not known here)
 *   media  the story's news section in English, on article pages only
 */
export const SUBSECTIONS: Record<(typeof SECTIONS)[number], readonly string[]> = {
  wiki: [
    'home',
    ...CONTENT_SECTIONS.map((s) => s.id), // content sections, from src/config/sections.ts
    'contact', 'error',
    'site', // pages about the site itself (development notes, sitemap, search)
  ],
  shop: ['packs', 'apparel', 'camp'],
  media: ['local', 'transportation', 'weather', 'food', 'sports'],
};

/**
 * page.name: lowercase, colon-separated breadcrumb that starts with the section (the site),
 * e.g. "wiki:implementation:sdr", "wiki:home", "shop:product:tidepool-daypack".
 */
export const PAGE_NAME_PATTERN = /^[a-z0-9-]+(:[a-z0-9-]+)*$/;

/** GA4 events pushed to dataLayer. snake_case; Google's recommended names first. */
export const GA4_EVENTS = [
  'page_data_ready',
  // ecommerce (Google recommended)
  'view_item_list', 'select_item', 'view_item', 'add_to_cart', 'remove_from_cart',
  'add_to_wishlist', 'view_cart', 'begin_checkout', 'add_shipping_info',
  'add_payment_info', 'purchase', 'view_promotion', 'select_promotion',
  // video (same names GA4 uses for YouTube)
  'video_start', 'video_progress', 'video_complete', 'video_pause', 'video_seek',
  // content and navigation
  'scroll_depth', 'content_click', 'filter_applied',
  'page_scroll', // 25/50/75/100% of the whole page, every page (src/scripts/scroll.ts)
  'search', // site search (Google recommended event; search_term)
  'link_click', // named link or button with no event of its own (src/scripts/link-names.ts)
  'file_download', // link to a file (/downloads/…, xlsx, pdf…): file_name, file_extension, link_url, link name and region
  'outbound_click', // link to another site: link_domain, link_url, link name and region
  // forms (generate_lead is Google recommended)
  'form_start', 'generate_lead', 'form_error',
  // language
  'language_switch',
] as const;

/** Adobe Client Data Layer events. Lowercase words, object then action. */
export const ADOBE_EVENTS = [
  'page loaded',
  'product list viewed', 'product clicked', 'product viewed', 'cart add', 'cart remove',
  'wishlist add', 'cart viewed', 'checkout started', 'checkout step', 'purchase',
  'promotion viewed', 'promotion clicked', 'search filtered',
  'media start', 'media milestone', 'media complete', 'media pause', 'media seek',
  'content scrolled', 'content clicked',
  'page scrolled', // 25/50/75/100% of the whole page, every page (src/scripts/scroll.ts)
  'search performed', // site search, with search.term and search.results
  'link clicked', // named link or button with no event of its own (src/scripts/link-names.ts)
  'file downloaded', // link to a file: link {name, region, url} and file {name, extension}; event17
  'exit link clicked', // link to another site: link {name, region, url}; event18
  'form started', 'form submitted', 'form error',
  'language switched',
] as const;

/** page.language: the language of the page itself (BCP 47). */
export const PAGE_LANGUAGES = ['en-CA', 'fr-CA'] as const;

/**
 * Keys that would mean personal data is in the data layer. Checked on every
 * push outside production. ("name" isn't listed: products, forms and
 * promotions legitimately have names.)
 */
export const FORBIDDEN_KEYS = ['email', 'phone', 'address', 'message', 'firstName', 'lastName', 'fullName', 'password'] as const;

export function checkPage(page: Record<string, unknown>, where: string) {
  const problems: string[] = [];
  const t = String(page.type ?? '');
  const s = String(page.section ?? '');
  const sub = page.subsection === undefined ? '' : String(page.subsection);
  const n = String(page.name ?? '');
  if (!(PAGE_TYPES as readonly string[]).includes(t)) problems.push(`page.type "${t}" isn't in PAGE_TYPES`);
  if (!(SECTIONS as readonly string[]).includes(s)) problems.push(`page.section "${s}" isn't in SECTIONS (wiki, shop or media)`);
  else {
    if (s === 'wiki' && !sub) problems.push('page.subsection is required on the wiki');
    if (sub && !SUBSECTIONS[s as keyof typeof SUBSECTIONS].includes(sub)) problems.push(`page.subsection "${sub}" isn't in SUBSECTIONS for "${s}"`);
  }
  if (!PAGE_NAME_PATTERN.test(n)) problems.push(`page.name "${n}" must be lowercase and colon-separated`);
  if (n && s && !n.startsWith(s + ':')) problems.push(`page.name "${n}" must start with its section "${s}:"`);
  // On the wiki the next part of the name is the subsection: "wiki:implementation:sdr", "wiki:contact".
  if (s === 'wiki' && sub && n !== `wiki:${sub}` && !n.startsWith(`wiki:${sub}:`)) {
    problems.push(`page.name "${n}" must be "wiki:${sub}" or start with "wiki:${sub}:"`);
  }
  if (!page.siteName) problems.push('page.siteName is missing');
  if (!(PAGE_LANGUAGES as readonly string[]).includes(String(page.language ?? ''))) {
    problems.push(`page.language "${page.language}" isn't in PAGE_LANGUAGES`);
  }
  if (problems.length) {
    throw new Error(`Analytics convention check failed for ${where}:\n  - ${problems.join('\n  - ')}\nSee src/config/analytics.ts`);
  }
}
