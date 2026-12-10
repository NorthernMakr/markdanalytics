// The site's content sections: ONE place that drives the main menu, section
// addresses (English and French), hub pages, the allowed analytics
// `page.subsection` values on the wiki, the sitemap and llms.txt.
//
// To add a section: add an entry here, then create
//   src/content/pages/<id>/index.md        (English hub page)
//   src/content/pages/fr/<id>/index.md     (French hub page)
// Pages inside a section are Markdown files next to index.md (same file name
// in fr/). Their French address comes from FR_SEGMENTS in src/i18n/index.ts.
//
// The demo store and media site aren't content sections (they have their own
// layouts) but appear in the menu; see NAV below.

export interface Section {
  /** English URL segment and analytics page.subsection value (on the wiki). */
  id: string;
  /** French URL segment. */
  fr: string;
  /** Short menu label. */
  nav: { en: string; fr: string };
  /** Full section name (hub page heading, breadcrumbs). */
  title: { en: string; fr: string };
  /** Left out of the main menu and the home page. Its pages stay live at the same addresses. */
  hidden?: boolean;
}

export const SECTIONS: Section[] = [
  { id: 'basics', fr: 'notions-de-base', hidden: true,
    nav: { en: 'Basics', fr: 'Notions de base' },
    title: { en: 'Digital analytics basics', fr: 'Notions de base en analytique numérique' } },
  // Process pages are reached from the implementation map on the home page.
  { id: 'process', fr: 'processus', hidden: true,
    nav: { en: 'Process', fr: 'Processus' },
    title: { en: 'Running an analytics practice', fr: 'Diriger une pratique d’analytique' } },
  { id: 'implementation', fr: 'mise-en-oeuvre',
    nav: { en: 'Implementation', fr: 'Mise en œuvre' },
    title: { en: 'Implementation artifacts', fr: 'Livrables de mise en œuvre' } },
  { id: 'data-quality', fr: 'qualite-des-donnees',
    nav: { en: 'Data quality', fr: 'Qualité des données' },
    title: { en: 'Data quality monitoring', fr: 'Surveillance de la qualité des données' } },
  { id: 'case-studies', fr: 'etudes-de-cas',
    nav: { en: 'Case studies', fr: 'Études de cas' },
    title: { en: 'Analysis case studies', fr: 'Études de cas en analyse' } },
  { id: 'about', fr: 'a-propos',
    nav: { en: 'About', fr: 'À propos' },
    title: { en: 'About me', fr: 'À propos de moi' } },
];

/** A menu entry. `href` is the English path; links are localized when rendered. */
export interface NavItem {
  href: string;
  label: { en: string; fr: string };
  /** Drop-down entries under this item. The item still links to `href`; a caret button beside it opens the drop-down. */
  children?: {
    href: string; label: { en: string; fr: string };
    /** Show a fly-out listing every page in this content section (kept up to date from the content files). */
    flyoutSection?: string;
    /** Or a fly-out with a fixed list of links (a file under /downloads/ is linked as is, in both languages). */
    flyout?: { href: string; label: { en: string; fr: string } }[];
  }[];
}

/** Drop-downs, keyed by the menu item's English path. */
const SUBMENUS: Record<string, NavItem['children']> = {
  '/implementation/': [
    { href: '/process/implementation-map/', label: { en: 'Implementation Map', fr: 'Carte de mise en œuvre' } },
    { href: '/process/adobe-analytics-approach/', label: { en: 'Adobe Analytics', fr: 'Adobe Analytics' },
      flyout: [
        { href: '/process/adobe-analytics-approach/', label: { en: 'Approach', fr: 'Approche' } },
        { href: '/process/web-sdk-implementation-workflow/', label: { en: 'Web SDK Implementation Workflow', fr: 'Mise en œuvre du SDK Web' } },
        { href: '/process/datastreams/', label: { en: 'Datastreams', fr: 'Flux de données' } },
        { href: '/process/adobe-tags-data-elements-and-rules/', label: { en: 'Tags: Data Elements and Rules', fr: 'Tags : éléments de données et règles' } },
        { href: '/implementation/adobe-side-settings/', label: { en: 'Adobe-Side Settings', fr: 'Réglages côté Adobe' } },
        { href: '/process/adobe-attribution-at-a-glance/', label: { en: 'Attribution at a Glance', fr: 'L’attribution en un coup d’œil' } },
      ] },
    // One page for now, so a direct link, not a fly-out with the same page as its only child. Add a fly-out when GA4 has a second page.
    { href: '/process/google-analytics-approach/', label: { en: 'Google Analytics', fr: 'Google Analytics' } },
    // Nothing of its own yet: points at the CJA part of the variable setup page. Add a fly-out when CJA pages exist.
    { href: '/process/variable-setup/#customer-journey-analytics', label: { en: 'Adobe CJA', fr: 'Adobe CJA' } },
    { href: '/process/variable-setup/', label: { en: 'Variable Setup: Adobe, CJA, GA4', fr: 'Configuration des variables : Adobe, CJA, GA4' } },
    { href: '/process/consent-handling/', label: { en: 'Consent Handling', fr: 'Gestion du consentement' } },
    { href: '/process/multilingual-sites/', label: { en: 'Measuring a Multilingual Site', fr: 'Mesurer un site multilingue' } },
    { href: '/implementation/', label: { en: 'Implementation Artifacts', fr: 'Livrables de mise en œuvre' }, flyoutSection: 'implementation' },
  ],
  '/data-quality/': [
    { href: '/data-quality/', label: { en: 'Data Quality Monitoring', fr: 'Surveillance de la qualité des données' } },
    { href: '/data-quality/testing-adobe-web-sdk-without-an-adobe-account/', label: { en: 'Testing the Adobe Web SDK Without an Adobe Account', fr: 'Tester l’Adobe Web SDK sans compte Adobe' } },
    { href: '/data-quality/checking-analytics-calls-in-devtools/', label: { en: 'Checking Analytics Calls in DevTools', fr: 'Vérifier les appels d’analytique dans DevTools' } },
    { href: '/data-quality/sdr-compliance-checker/', label: { en: 'SDR Compliance Checker', fr: 'Vérificateur de conformité à la SDR' },
      flyout: [{ href: '/downloads/sdr-check-sample-report.html', label: { en: 'Sample Report', fr: 'Exemple de rapport (en anglais)' } }] },
  ],
};

/** Main menu, in order. */
export const NAV: NavItem[] = [
  ...SECTIONS.filter((s) => s.id !== 'about' && !s.hidden).map((s) => ({ href: `/${s.id}/`, label: s.nav, children: SUBMENUS[`/${s.id}/`] })),
  { href: '/shop/', label: { en: 'Store', fr: 'Boutique' } },
  { href: '/media/', label: { en: 'Media site', fr: 'Site média' } },
  { href: '/about/', label: SECTIONS.find((s) => s.id === 'about')!.nav },
];

export const sectionById = (id: string) => SECTIONS.find((s) => s.id === id);
