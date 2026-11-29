// Site search: runs in the browser on each site's search page.
// Reads ?q=, matches it against the index embedded in the page, lists the
// results, then sends one search event:
//   dataLayer:      { event: 'search', search_term, search_results, search_site }
//   adobeDataLayer: { event: 'search performed', search: { term, results, site } }
// Adobe: prop24 + eVar24 search term, event9 search, event10 when nothing is found.
// Result clicks are named by link-names.ts (search:results:{position}:…).
import { ga4, adobe } from './lab';
import { trackLinkNames } from './link-names';

export interface SearchItem { url: string; title: string; text: string; linkName: string; itemId?: string; itemName?: string }

/** Lowercase, accents removed: "Météo" and "meteo" match. */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Every word of the query must appear; title matches rank first. */
export function search(items: SearchItem[], query: string): SearchItem[] {
  const words = fold(query).split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return [];
  return items
    .map((it) => {
      const title = fold(it.title), all = `${title} ${fold(it.text)}`;
      if (!words.every((w) => all.includes(w))) return null;
      return { it, score: words.filter((w) => title.includes(w)).length };
    })
    .filter((x): x is { it: SearchItem; score: number } => x !== null)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.it);
}

/**
 * The term as analytics receives it: trimmed, single spaces, lowercase, 100
 * characters at most. It's the visitor's own words, so it stays in the language
 * they typed (page.language tells the languages apart). Anything that looks like
 * an email address or a phone or card number becomes "[redacted]" (BR-10).
 */
export function analyticsTerm(query: string): string {
  const t = query.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 100);
  if (/@/.test(t) || /[0-9]{6,}/.test(t.replace(/[^0-9a-z@]/gi, ''))) return '[redacted]';
  return t;
}

export function runSearchPage(site: string) {
  const items: SearchItem[] = JSON.parse(document.getElementById('search-index')!.textContent || '[]');
  // Base.astro keeps what was typed in labSearchQuery; the address may already read ?q=[redacted]
  const query = (window as { labSearchQuery?: string }).labSearchQuery ?? new URLSearchParams(location.search).get('q') ?? '';
  const input = document.querySelector<HTMLInputElement>('.search-page input[name="q"]');
  if (input) input.value = query;
  const list = document.querySelector<HTMLOListElement>('.search-results')!;
  const status = document.querySelector<HTMLElement>('.search-status')!;
  const fr = document.documentElement.lang.startsWith('fr');
  trackLinkNames();
  if (!query.trim()) { status.textContent = fr ? 'Tapez un mot pour lancer la recherche.' : 'Type a word to search.'; return; }

  const found = search(items, query);
  status.textContent = fr
    ? `${found.length} résultat${found.length === 1 ? '' : 's'} pour « ${query} »`
    : `${found.length} result${found.length === 1 ? '' : 's'} for “${query}”`;
  found.forEach((it, i) => {
    const li = document.createElement('li');
    li.dataset.position = String(i + 1);
    if (it.itemId) { li.dataset.itemId = it.itemId; li.dataset.itemName = it.itemName; }
    const a = Object.assign(document.createElement('a'), { href: it.url, textContent: it.title });
    a.dataset.linkName = it.linkName; // English, so the name is the same on both language versions
    const p = Object.assign(document.createElement('p'), { textContent: it.text.length > 180 ? it.text.slice(0, 177) + '…' : it.text });
    li.append(a, p);
    list.append(li);
  });

  const term = analyticsTerm(query);
  ga4({ event: 'search', search_term: term, search_results: found.length, search_site: site });
  adobe({ event: 'search performed', search: { term, results: found.length, site } });
}
