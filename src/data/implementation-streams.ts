// The implementation map's steps: ONE source for the diagram, the status tables and the
// four-streams page (/process/implementation-map/). `status` is what this site has today:
//   live     built and running or published here
//   partial  partly covered, or simulated because there's no Adobe account
//   planned  not on the site yet
// Streams 1 and 2 differ by platform (ADOBE_STREAMS, GA4_STREAMS); streams 3 and 4 are shared
// (GA4_STREAMS reuses them, with two notes changed). Keep the statuses honest when content lands.

export type Status = 'live' | 'partial' | 'planned';
export interface Box { label: { en: string; fr: string }; status: Status; href?: string; hash?: { en: string; fr: string }; note: { en: string; fr: string } }
export interface Stream { title: { en: string; fr: string }; ordered: boolean; boxes: Box[] }


export const WEBSDK = '/data-quality/testing-adobe-web-sdk-without-an-adobe-account/';
export const VARS = '/process/variable-setup/';

export const HUB: Box[] = [
  { label: { en: 'Requirements', fr: 'Besoins d’affaires' }, status: 'live', href: '/implementation/business-requirements/',
    note: { en: 'Mock business requirements for the demo store and news site', fr: 'Besoins d’affaires fictifs de la boutique et du site de nouvelles' } },
  { label: { en: 'SDR', fr: 'SDR' }, status: 'live', href: '/implementation/sdr/',
    note: { en: 'Every variable, its requirement, data layer source and settings', fr: 'Chaque variable, son besoin, sa source dans la couche de données et ses réglages' } },
];

export const ADOBE_STREAMS: Stream[] = [
  { title: { en: '1. Analytics platform setup', fr: '1. Configuration de la plateforme' }, ordered: true, boxes: [
    { label: { en: 'Permissions', fr: 'Autorisations' }, status: 'planned',
      note: { en: 'Who can change variables, tags and report settings', fr: 'Qui peut modifier les variables, les balises et les réglages de rapports' } },
    { label: { en: 'Report suites', fr: 'Suites de rapports' }, status: 'planned',
      note: { en: 'No page of its own yet; no Adobe account to configure report suites in', fr: 'Pas encore de page; aucun compte Adobe pour configurer les suites de rapports' } },
    { label: { en: 'Variable settings', fr: 'Réglages des variables' }, status: 'live', href: VARS,
      note: { en: 'How variables are set up in Adobe Analytics, CJA and GA4', fr: 'Comment configurer les variables dans Adobe Analytics, CJA et GA4' } },
    { label: { en: 'XDM schema (if CJA)', fr: 'Schéma XDM (si CJA)' }, status: 'partial', href: VARS, hash: { en: 'customer-journey-analytics', fr: 'customer-journey-analytics' },
      note: { en: 'Standard XDM fields are sent; no custom schema yet', fr: 'Les champs XDM standards sont envoyés; pas encore de schéma personnalisé' } },
    { label: { en: 'Datastreams', fr: 'Flux de données' }, status: 'partial', href: '/process/datastreams/',
      note: { en: 'Setup steps, decisions and pitfalls explained; the stand-in Edge Network on this domain simulates the datastream', fr: 'Étapes, décisions et pièges expliqués; la doublure de l’Edge Network sur ce domaine simule le flux de données' } },
  ] },
  { title: { en: '2. Page and tag setup', fr: '2. Configuration des pages et des balises' }, ordered: true, boxes: [
    { label: { en: 'Data layer', fr: 'Couche de données' }, status: 'live', href: '/implementation/data-layer-specification/',
      note: { en: 'Specified, built and enforced at build time', fr: 'Spécifiée, construite et vérifiée à la compilation' } },
    { label: { en: 'Base page code', fr: 'Code de base des pages' }, status: 'live', href: '/implementation/how-this-sites-data-layer-works/',
      note: { en: 'One page object, pushed before any tag manager loads', fr: 'Un seul objet de page, poussé avant tout gestionnaire de balises' } },
    { label: { en: 'Web SDK extension', fr: 'Extension Web SDK' }, status: 'partial', href: WEBSDK,
      note: { en: 'Adobe’s real Web SDK, loaded by a script instead of a Tags property', fr: 'Le vrai Web SDK d’Adobe, chargé par un script plutôt que par une propriété Tags' } },
    { label: { en: 'Data elements', fr: 'Éléments de données' }, status: 'partial', href: WEBSDK, hash: { en: 'xdm-mapping', fr: 'correspondance-xdm' },
      note: { en: 'Done in code by the bridge script (workaround)', fr: 'Faits en code par le script passerelle (solution de rechange)' } },
    { label: { en: 'Rules', fr: 'Règles' }, status: 'partial', href: WEBSDK, hash: { en: 'how-a-request-flows', fr: 'le-parcours-dune-requête' },
      note: { en: 'Done in code by the bridge script (workaround)', fr: 'Faites en code par le script passerelle (solution de rechange)' } },
    { label: { en: 'Consent handling', fr: 'Gestion du consentement' }, status: 'partial', href: '/process/consent-handling/',
      note: { en: 'The standard is written, with consent categories and defaults by region; the banner is not built yet', fr: 'La norme est rédigée, avec les catégories de consentement et les réglages par région; le bandeau n’est pas encore construit' } },
  ] },
  { title: { en: '3. Procedure and documentation', fr: '3. Procédures et documentation' }, ordered: false, boxes: [
    { label: { en: 'Engagement model', fr: 'Modèle d’engagement' }, status: 'planned',
      note: { en: 'How teams bring work to the analytics team', fr: 'Comment les équipes confient du travail à l’équipe d’analytique' } },
    { label: { en: 'Developer onboarding', fr: 'Accueil des développeurs' }, status: 'partial', href: '/implementation/sdr-developers/',
      note: { en: 'The developer view of the SDR; a full onboarding guide is planned', fr: 'La vue de la SDR pour les développeurs; un guide d’accueil complet est prévu' } },
    { label: { en: 'Sample specs', fr: 'Spécifications types' }, status: 'live', href: '/implementation/product-page-specification/',
      note: { en: 'Product page specification with wireframe and acceptance criteria', fr: 'Spécification de la fiche produit, avec maquette et critères d’acceptation' } },
    { label: { en: 'Naming conventions', fr: 'Conventions de nommage' }, status: 'live', href: '/process/', hash: { en: 'naming-conventions', fr: 'conventions-de-nommage' },
      note: { en: 'Data layer keys, GA4 names, Adobe values, link names, and variable numbers grouped by subject', fr: 'Clés de la couche de données, noms GA4, valeurs Adobe, noms de liens et numéros de variables regroupés par sujet' } },
    { label: { en: 'Change process', fr: 'Processus de changement' }, status: 'live', href: '/process/', hash: { en: 'adding-or-changing-a-variable', fr: 'ajouter-ou-modifier-une-variable' },
      note: { en: 'Adding, changing and retiring a variable', fr: 'Ajouter, modifier et retirer une variable' } },
  ] },
  { title: { en: '4. Maintenance plan', fr: '4. Plan de maintenance' }, ordered: false, boxes: [
    { label: { en: 'QA procedures', fr: 'Procédures d’AQ' }, status: 'partial', href: '/process/', hash: { en: 'qa-standards', fr: 'normes-dassurance-qualité' },
      note: { en: 'Standards are written and an automated SDR check exists; sample QA documents are in progress', fr: 'Les normes sont rédigées et une vérification automatisée de la SDR existe; les documents d’AQ types sont en cours' } },
    { label: { en: 'Data monitoring', fr: 'Surveillance des données' }, status: 'partial', href: '/data-quality/sdr-compliance-checker/',
      note: { en: 'The SDR compliance checker checks what each page sends, run by hand; scheduled runs and daily checks of collected data (volumes, nulls, unexpected values) are not built', fr: 'Le vérificateur de conformité SDR vérifie ce que chaque page envoie, lancé à la main; les exécutions planifiées et les vérifications quotidiennes des données recueillies (volumes, valeurs nulles, valeurs inattendues) ne sont pas construites' } },
    { label: { en: 'Data alerts', fr: 'Alertes de données' }, status: 'planned',
      note: { en: 'Alerts when a key metric or variable breaks', fr: 'Alertes quand une mesure ou une variable clé se brise' } },
    { label: { en: 'Release validation', fr: 'Validation des versions' }, status: 'live', href: '/data-quality/',
      note: { en: 'Build-time convention checks and browser tests on every change', fr: 'Vérifications à la compilation et tests en navigateur à chaque changement' } },
    { label: { en: 'Periodic audit', fr: 'Audit périodique' }, status: 'partial', href: '/data-quality/sdr-compliance-checker/',
      note: { en: 'Quarterly re-check is defined; the SDR compliance checker is built and proven on the demo sites, not yet scheduled', fr: 'La revérification trimestrielle est définie; le vérificateur de conformité SDR est construit et éprouvé sur les sites démo, mais pas encore planifié' } },
    { label: { en: 'SDR updates', fr: 'Mises à jour de la SDR' }, status: 'live', href: '/implementation/sdr/', hash: { en: 'one-source-three-views-one-workbook', fr: 'une-source-trois-vues-un-classeur' },
      note: { en: 'One data file feeds every view, so findings are fixed once', fr: 'Un seul fichier alimente toutes les vues : on corrige une fois' } },
  ] },
];

// Google Analytics 4 version. Streams 1 and 2 are GA4-specific; stream 3 is shared;
// stream 4 is shared except two notes. Statuses are what this site has today.
export const DL = '/implementation/how-this-sites-data-layer-works/';
export const GA4_STREAMS: Stream[] = [
  { title: { en: '1. Analytics platform setup', fr: '1. Configuration de la plateforme' }, ordered: true, boxes: [
    { label: { en: 'Permissions', fr: 'Autorisations' }, status: 'planned',
      note: { en: 'Who can edit the property, publish the Tag Manager container and register custom dimensions', fr: 'Qui peut modifier la propriété, publier le conteneur Tag Manager et enregistrer des dimensions personnalisées' } },
    { label: { en: 'Property and data stream', fr: 'Propriété et flux de données' }, status: 'partial',
      note: { en: 'A web data stream receives this site’s hits today; no page of its own yet', fr: 'Un flux de données Web reçoit les appels de ce site; pas encore de page' } },
    { label: { en: 'Custom dimensions', fr: 'Dimensions personnalisées' }, status: 'partial', href: VARS, hash: { en: 'ga4', fr: 'ga4' },
      note: { en: 'How a parameter becomes a registered dimension, with its scope and limits; the registration itself is not checked in GA4’s reports', fr: 'Comment un paramètre devient une dimension enregistrée, avec sa portée et ses limites; l’enregistrement lui-même n’est pas vérifié dans les rapports de GA4' } },
    { label: { en: 'Enhanced measurement', fr: 'Mesure améliorée' }, status: 'planned',
      note: { en: 'GA4’s own scroll (90%) and site search events arrive beside this site’s; which to turn off is not decided', fr: 'Les événements de défilement (90 %) et de recherche de GA4 arrivent à côté de ceux du site; reste à décider lesquels désactiver' } },
    { label: { en: 'Key events and export', fr: 'Événements clés et exportation' }, status: 'planned',
      note: { en: 'Which events count as key events, and the BigQuery export; neither is set up', fr: 'Quels événements comptent comme événements clés, et l’exportation BigQuery; ni l’un ni l’autre n’est configuré' } },
  ] },
  { title: { en: '2. Page and tag setup', fr: '2. Configuration des pages et des balises' }, ordered: true, boxes: [
    { label: { en: 'Data layer', fr: 'Couche de données' }, status: 'live', href: '/implementation/data-layer-specification/',
      note: { en: 'Specified, built and enforced at build time', fr: 'Spécifiée, construite et vérifiée à la compilation' } },
    { label: { en: 'Base page code', fr: 'Code de base des pages' }, status: 'live', href: '/implementation/how-this-sites-data-layer-works/',
      note: { en: 'One page object, pushed before any tag manager loads', fr: 'Un seul objet de page, poussé avant tout gestionnaire de balises' } },
    { label: { en: 'Tag Manager container', fr: 'Conteneur Tag Manager' }, status: 'live', href: DL, hash: { en: 'pushed-to-both-layers-before-any-tag-manager-loads', fr: 'envoyé-dans-les-deux-couches-avant-tout-gestionnaire-de-balises' },
      note: { en: 'Built from one script and published; the Google tag fires on a custom event, after the page data is in the data layer', fr: 'Construit par un seul script et publié; la balise Google se déclenche sur un événement personnalisé, une fois les données de page dans la couche de données' } },
    { label: { en: 'Data layer variables', fr: 'Variables de couche de données' }, status: 'live', href: '/implementation/sdr/',
      note: { en: 'Each SDR row has its GA4 parameter or item field next to the Adobe variable', fr: 'Chaque ligne de la SDR indique son paramètre ou champ d’article GA4 à côté de la variable Adobe' } },
    { label: { en: 'Tags and triggers', fr: 'Balises et déclencheurs' }, status: 'live', href: DL, hash: { en: 'ecommerce-and-media-follow-each-platforms-conventions', fr: 'le-commerce-et-les-médias-suivent-les-conventions-de-chaque-plateforme' },
      note: { en: 'Page views, scroll, links, files, search, video, forms and ecommerce, using Google’s recommended event names', fr: 'Pages vues, défilement, liens, fichiers, recherche, vidéo, formulaires et commerce, avec les noms d’événements recommandés par Google' } },
    { label: { en: 'Consent mode', fr: 'Mode de consentement' }, status: 'partial', href: '/process/consent-handling/',
      note: { en: 'The standard is written; the banner is not built, so Tag Manager loads with no consent defaults', fr: 'La norme est rédigée; le bandeau n’est pas construit, donc Tag Manager se charge sans réglages de consentement par défaut' } },
  ] },
  ADOBE_STREAMS[2],
  { ...ADOBE_STREAMS[3], boxes: ADOBE_STREAMS[3].boxes.map((b) =>
    b.label.en === 'QA procedures' ? { ...b, note: { en: 'Standards are written; GA4 hits can be recorded and privacy-scanned by the checker, but not yet compared with the SDR’s GA4 columns', fr: 'Les normes sont rédigées; le vérificateur peut enregistrer les appels GA4 et y chercher des données personnelles, mais pas encore les comparer aux colonnes GA4 de la SDR' } }
    : b.label.en === 'Data monitoring' ? { ...b, note: { en: 'The checker reads the GA4 requests each page sends, run by hand; scheduled runs and checks of the data inside GA4 are not built', fr: 'Le vérificateur lit les requêtes GA4 de chaque page, lancé à la main; les exécutions planifiées et les vérifications des données dans GA4 ne sont pas construites' } }
    : b) },
];
export const STREAMS_BY_PLATFORM = { adobe: ADOBE_STREAMS, ga4: GA4_STREAMS } as const;

export const STATUS: Record<Status, { en: string; fr: string }> = {
  live: { en: 'On this site', fr: 'Sur ce site' },
  partial: { en: 'Partial or simulated', fr: 'Partiel ou simulé' },
  planned: { en: 'Planned', fr: 'Prévu' },
};


/** The four streams of work, one entry per stream (same order as the STREAMS arrays). `differs`: the steps are not the same for Adobe and GA4. */
export const STREAM_INFO: { differs: boolean; what: { en: string; fr: string } }[] = [
  { differs: true, what: { en: 'What gets configured inside the analytics tool.', fr: 'Ce qui se configure dans l’outil d’analytique.' } },
  { differs: true, what: { en: 'What runs in the browser: data layer, base code and tags.', fr: 'Ce qui s’exécute dans le navigateur : couche de données, code de base et balises.' } },
  { differs: false, what: { en: 'How people work with the implementation: standards, specs and onboarding.', fr: 'Comment les gens travaillent avec la mise en œuvre : normes, spécifications et accueil.' } },
  { differs: false, what: { en: 'How it stays correct after launch: QA, monitoring and audits.', fr: 'Comment elle reste exacte après le lancement : AQ, surveillance et audits.' } },
];
