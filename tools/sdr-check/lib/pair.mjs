// Pair each Adobe hit with the data layer push that caused it (same page load).
// 1) same name  2) page views with page-view-like pushes  3) the rest in order.
const PAGE_VIEW_LIKE = /^(page[ _-]?(loaded|view(ed)?|data[ _-]?ready)|pageview|virtual ?page ?view)$/i;
const IGNORED = (name) => !name || /^gtm\./.test(name) || /^adobe_/.test(name);

export function pairHitsWithPushes(pushes, hits) {
  const free = pushes.filter((p) => p.entry && typeof p.entry.event === 'string' && !IGNORED(p.entry.event)).map((p) => p);
  const used = new Set();
  const pairs = new Map();
  const take = (hit, push) => { used.add(push); pairs.set(hit, push); };
  for (const h of hits) {
    const p = free.find((x) => !used.has(x) && x.entry.event === h.eventName);
    if (p) take(h, p);
  }
  for (const h of hits) {
    if (pairs.has(h) || h.kind !== 'page-view') continue;
    const p = free.find((x) => !used.has(x) && PAGE_VIEW_LIKE.test(x.entry.event));
    if (p) take(h, p);
  }
  for (const h of hits) {
    if (pairs.has(h) || h.kind !== 'interaction') continue;
    const p = free.find((x) => !used.has(x) && !PAGE_VIEW_LIKE.test(x.entry.event));
    if (p) take(h, p);
  }
  return pairs;
}
