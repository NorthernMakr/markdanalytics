// Search indexes for the three sites, built when the site is built and embedded
// in each search page (a few dozen entries, so no server and no separate file).
//   wiki   this site's own pages (the same list as the sitemap)
//   store  the demo store's products
//   media  the demo news site's stories
// Each entry has the visible text in the page's language, plus the ENGLISH
// values analytics needs (link name, product ID and name), as on every page.
import { getIndexablePages } from './indexable';
import { products, productText, categoryLabel } from '../data/products';
import { articles, articleText } from '../data/articles';
import { localize, type Lang } from '../i18n';

export type SearchSite = 'wiki' | 'store' | 'media';

export interface SearchItem {
  url: string;
  title: string;
  text: string;
  /** English link name for analytics (slug). Products use itemId/itemName instead. */
  linkName: string;
  itemId?: string;
  itemName?: string;
}

/** Search page address for each site (English; localize() gives the French one). */
export const SEARCH_PATH: Record<SearchSite, string> = { wiki: '/search/', store: '/shop/search/', media: '/media/search/' };

export async function searchIndex(site: SearchSite, lang: Lang): Promise<SearchItem[]> {
  if (site === 'store') {
    return products.map((p) => {
      const t = productText(p, lang);
      return {
        url: localize(`/shop/product/${p.slug}/`, lang), title: t.name,
        text: `${t.blurb} ${categoryLabel(p.category, lang)} ${t.details.join(' ')}`,
        linkName: p.name, itemId: p.sku, itemName: p.name,
      };
    });
  }
  if (site === 'media') {
    return articles.map((a) => {
      const t = articleText(a, lang);
      return { url: localize(`/media/article/${a.slug}/`, lang), title: t.headline, text: `${t.dek} ${t.section}`, linkName: a.slug };
    });
  }
  const pages = (await getIndexablePages()).filter((p) => p.lang === lang && p.basePath !== '/sitemap/');
  return pages.map((p) => ({
    url: p.path, title: p.title, text: p.description,
    linkName: p.basePath.replace(/^\/|\/$/g, '').replace(/\//g, '-') || 'home',
  }));
}
