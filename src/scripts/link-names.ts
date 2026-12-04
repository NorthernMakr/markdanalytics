// Automatic link names: region:element:detail
// Spec: /implementation/product-page-specification/ (section 4). Recorded in the
// SDR for developers (/implementation/sdr-developers/), which shows this file.
//
// Templates mark CONTAINERS, not links. Every link inside inherits the context:
//   data-region="header"        where the link is: header, pdp, footer, search, home, body (fixed list)
//   data-module="nav"           which component it's in (optional). On the link
//                               itself, the link IS the component (logo, cart)
//                               and its text is left out.
//   data-group="Process"        a level between the module and the link, for menus with drop-downs.
//                               Nested groups all count, outermost first.
//   data-position="2"           place in a repeating list, counting from 1
//   data-item-id="TG-PK-101"    what the link acts on (optional), with
//   data-item-name="Tidepool daypack"   its English name
//   data-link-by="destination"  (on a container) its links are named from where they GO, not from their
//                               text: for prose that is translated (Markdown pages, hub lists). The name is
//                               the same in every language: an internal link uses the English path
//                               (/fr/mise-en-oeuvre/sdr/ becomes implementation-sdr), a file its name without
//                               the language ending (sdr-en.xlsx becomes sdr-xlsx), another site its host and
//                               first path part (experienceleague-adobe-com-docs). Buttons and inputs in
//                               such a container are not tracked.
//   data-link-skip              (on an element or a container) never tracked: menu caret buttons.
// On a link:
//   data-link-name="Packs & bags"   its English text: needed on French pages, and
//                                   where the visible text changes (Saved!). In a
//                                   data-link-by container it replaces the destination.
//   data-link-event                 the element sends its own event (add to cart,
//                                   language switch…): it gets the name added to
//                                   that event, and no extra link_click is sent
//
// Name = region : module : group(s) : position : link text : item name : item id
// Empty parts are dropped. Link text is dropped when it repeats the item name
// (a product card's title link). Lowercase, hyphens, 100 characters at most.
//
// A link to a file (/downloads/…, or xlsx, pdf, json, csv, zip, doc, ppt) and a link to another site send
// their own event instead of the generic link click, with the same name and region:
//   file_download / file downloaded      (file name and extension)
//   outbound_click / exit link clicked   (the other site's domain, in GA4)
// Same-page anchors (#section) and mailto: or tel: links are not tracked.
import { ga4, adobe } from './lab';
import { basePath } from '../i18n';

/** "Packs & bags" → "packs-and-bags". Accents are stripped as a safety net; names should already be English. */
export const slug = (s?: string | null) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const TRACKED = 'a, button, input[type="radio"]';

export type LinkKind = 'link' | 'download' | 'exit';
export interface LinkContext {
  name: string;
  region: string;
  /** link: stays on this site; download: a file on this site; exit: another site. */
  kind: LinkKind;
  /** Anchors only: where it goes (path and query on this site; address without query or #anchor on another site). */
  url?: string;
  /** Files only. */
  file?: { name: string; extension: string };
}

const FILE_EXT = /\.(xlsx?|pdf|json|csv|zip|docx?|pptx?)$/i;
const LOCALE_SEGMENT = /^[a-z]{2}(-[a-z]{2})?$/i; // "en", "fr", "en-ca": a language folder, not a topic
const bareHost = (h: string) => h.replace(/^www\./, '');

interface Dest { kind: LinkKind; url: string; label: string; file?: { name: string; extension: string } }

/** A link in HTML (<a>) or inside an SVG diagram (the implementation map). An SVG anchor's .href is not a string, so read the attribute. */
type AnchorLike = HTMLAnchorElement | SVGAElement;
const isAnchor = (e: Element | null | undefined): e is AnchorLike =>
  e instanceof HTMLAnchorElement || (typeof SVGAElement !== 'undefined' && e instanceof SVGAElement);

/** Where an anchor goes, or undefined for links that aren't tracked (same-page anchors, mailto:, tel:, no address). */
function destination(a: AnchorLike): Dest | undefined {
  const href = a.getAttribute('href');
  if (!href) return undefined;
  let u: URL;
  try { u = new URL(href, location.href); } catch { return undefined; }
  if (!/^https?:$/.test(u.protocol)) return undefined;
  const external = bareHost(u.hostname) !== bareHost(location.hostname);
  if (!external && u.hash && u.pathname === location.pathname && u.search === location.search) return undefined;
  if (external) {
    const first = u.pathname.split('/').filter(Boolean).find((seg) => !LOCALE_SEGMENT.test(seg));
    return { kind: 'exit', url: u.origin + u.pathname, label: slug([bareHost(u.hostname), first].filter(Boolean).join(' ')) };
  }
  if (a.hasAttribute('download') || u.pathname.startsWith('/downloads/') || FILE_EXT.test(u.pathname)) {
    const file = decodeURIComponent(u.pathname.split('/').pop() ?? '');
    const ext = (file.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();
    const base = file.replace(/\.[a-z0-9]+$/i, '').replace(/[-_](en|fr)$/i, '');
    return { kind: 'download', url: u.pathname, label: slug(`${base} ${ext}`), file: { name: file, extension: ext } };
  }
  return { kind: 'link', url: u.pathname + u.search, label: slug(basePath(u.pathname)) || 'home' };
}

/** The link name and region for an element, or undefined when it isn't inside a [data-region] or isn't tracked. */
export function linkContext(el: Element | null | undefined): LinkContext | undefined {
  const h = el as HTMLElement | null;
  const regionEl = h?.closest<HTMLElement>('[data-region]');
  if (!h || !regionEl || h.closest('[data-link-skip]')) return undefined;
  const within = (e: HTMLElement | null) => (e && regionEl.contains(e) ? e : null);
  const moduleEl = within(h.closest<HTMLElement>('[data-module]'));
  const dest = isAnchor(h) ? destination(h) : undefined;
  if (isAnchor(h) && !dest) return undefined;
  const kind: LinkKind = dest?.kind ?? 'link';
  const inProse = !!within(h.closest<HTMLElement>('[data-link-by="destination"]'));
  if (inProse && !dest) return undefined; // only links are named by destination
  const byDestination = inProse && h.dataset.linkName === undefined;

  const groups: string[] = [];
  for (let g = h.closest<HTMLElement>('[data-group]'); within(g); g = g!.parentElement?.closest<HTMLElement>('[data-group]') ?? null) {
    groups.unshift(slug(g!.dataset.group));
  }
  const item = h.closest<HTMLElement>('[data-item-id]');
  const itemName = slug(item?.dataset.itemName);
  let moduleName = moduleEl?.dataset.module;
  let label: string;
  if (byDestination) {
    // Prose: named by where it goes. Files and other sites get their own module.
    moduleName = kind === 'download' ? 'download' : kind === 'exit' ? 'exit' : moduleName ?? 'link';
    label = dest!.label;
  } else {
    const text = h.dataset.linkName ?? (h instanceof HTMLInputElement ? h.value : h.textContent);
    label = moduleEl === h ? '' : slug(text);
    if (label === itemName) label = '';
  }
  const name = [
    regionEl.dataset.region,
    moduleName,
    ...groups,
    h.closest<HTMLElement>('[data-position]')?.dataset.position,
    label,
    itemName,
    slug(item?.dataset.itemId),
  ].filter(Boolean).join(':').slice(0, 100);
  return { name, region: regionEl.dataset.region!, kind, url: dest?.url, file: dest?.file };
}

/** Fields to add to an element's own event: GA4 params and the Adobe `link` object. */
export const linkFields = (el: Element | null | undefined) => {
  const c = linkContext(el);
  return c
    ? { ga4: { link_name: c.name, link_region: c.region }, adobe: { link: { name: c.name, region: c.region } } }
    : { ga4: {}, adobe: {} };
};

/**
 * One listener for the whole page. For every tracked element without its own event it sends link_click / link clicked,
 * or file_download / file downloaded for a file, or outbound_click / exit link clicked for another site.
 * Safe to call twice (a layout and a page script both do): the second call does nothing.
 */
export function trackLinkNames(root: Document = document) {
  const once = root as Document & { __labLinkNames?: boolean };
  if (once.__labLinkNames) return;
  once.__labLinkNames = true;
  root.addEventListener('click', (e) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>(TRACKED);
    if (!el || el.dataset.linkEvent !== undefined) return;
    const c = linkContext(el);
    if (!c) return;
    if (c.kind === 'download' && c.file) {
      ga4({ event: 'file_download', file_name: c.file.name, file_extension: c.file.extension, link_url: c.url, link_name: c.name, link_region: c.region });
      adobe({ event: 'file downloaded', link: { name: c.name, region: c.region, url: c.url }, file: { name: c.file.name, extension: c.file.extension } });
    } else if (c.kind === 'exit') {
      ga4({ event: 'outbound_click', link_domain: new URL(c.url!).hostname, link_url: c.url, link_name: c.name, link_region: c.region });
      adobe({ event: 'exit link clicked', link: { name: c.name, region: c.region, url: c.url } });
    } else {
      ga4({ event: 'link_click', link_name: c.name, link_region: c.region, ...(c.url ? { link_url: c.url } : {}) });
      adobe({ event: 'link clicked', link: { name: c.name, region: c.region, ...(c.url ? { url: c.url } : {}) } });
    }
  });
}
