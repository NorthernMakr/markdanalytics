# markdanalytics.ca — working notes for Claude

Astro 7 static site on Cloudflare Workers (static assets + `src/worker.ts`).
Push to `main` → Cloudflare builds and deploys in ~2 min. Owner: Mark Dykeman.
Read this first; open other files only when the task needs them.

## Where things live

| Need to change… | Edit |
|---|---|
| Menu, sections, section addresses (EN/FR) | `src/config/sections.ts` (one place; drop-downs and fly-outs in `SUBMENUS`; a fly-out lists its section's pages automatically) |
| A content page | `src/content/pages/<section>/<file>.md`; French: `src/content/pages/fr/<section>/<same file>.md` |
| A page's French address | `FR_SEGMENTS` in `src/i18n/index.ts` |
| Section page layout / hub list | `src/pages/[section]/[...slug].astro` (French route just re-renders it) |
| Site name, tagline, tag IDs | `src/config/tags.ts` |
| Allowed page types/sections/events (enforced at build) | `src/config/analytics.ts` |
| `<head>`, data layer setup, load order | `src/layouts/Base.astro` |
| Site chrome (menu, footer) | `src/layouts/BlogLayout.astro`; store `ShopLayout.astro`; news `MediaLayout.astro` |
| Store events / video / scroll | `src/scripts/commerce.ts`, `video.ts`, `scroll.ts` |
| Site search (wiki, store, news) | index: `src/lib/search.ts`; box and results: `src/components/SearchBox.astro`, `SearchResults.astro`; matching + events: `src/scripts/search.ts` |
| Adobe Web SDK mapping (eVars/props/XDM) | `public/lab/websdk-bridge.js` |
| GA4 container | `gtm/build-container.py` → regenerate JSON with `python3 gtm/build-container.py` |
| Demo products / stories (with French text) | `src/data/products.ts`, `src/data/articles.ts` |
| Requirements + SDR (web pages AND Excel) | `src/data/sdr.json` → pages render it via `src/components/sdr/SdrTable.astro`; Excel: `python3 scripts/build-sdr-xlsx.py` then recalc (xlsx skill `recalc.py`) |
| Spec wireframe (numbered, EN/FR) | `python3 scripts/build-wireframes.py` → `public/images/specs/` |
| Implementation map (diagram + status table, EN/FR) | `src/components/ImplementationMap.astro` (edit `STREAMS`; each box has a status and a link) |
| Old URL → new URL | `public/_redirects` |
| Sitemap, RSS, llms.txt | generated from sections via `src/lib/indexable.ts`; no manual edits |

Adding a page = one Markdown file per language (+ an `FR_SEGMENTS` entry). Hubs, home cards,
sitemap, RSS and llms.txt update themselves. Template: `src/content/pages/_page-template.md`.

## Rules (the site is a portfolio; it must practise what it preaches)

- **Every analytics value is English**, whatever the page language (page names, titles,
  products, link names, video titles). Only the address is in the page's language.
  `page.language` / `user.browserLanguage` let analysts split languages.
- **Adobe:** eVars describe context and go on EVERY hit (eVar1 page name, eVar2 type, eVar3 site section = wiki/shop/media,
  eVar4 subsection when the page has one, eVar6 page language, eVar9 URL without decoration, eVar10 full URL, eVar11 browser
  language; Never expires, Most recent: keep the definition broad, the analyst narrows it in Workspace). A prop and its eVar
  share a number (blocks: 1-10 page, 11-20 visitor, 21-30 actions/finding things, 31-40 articles, 41-50 video). Props count things
  on their own hit: page views prop1 name, prop2 type, prop3 section, prop4 subsection, prop9 clean URL; other hits prop21 +
  eVar21 interaction (Hit expiry), prop22/eVar22 link name, prop23/eVar23 link location, prop41 video title. There is NO language
  match variable: it stays in the data layer only (a segment on eVar6 + eVar11 finds matches and mismatches). Page names start with
  the site: `wiki:implementation:sdr`, `wiki:home`, `shop:cart`, `media:article:<slug>`; `page.subsection` is the next level.
- **GA4 purchase `value`** = sum of price × quantity (no tax/shipping). Adobe XDM
  `order.priceTotal` includes tax and shipping.
- No personal data in data layers. Contact address lives only in the `CONTACT_TO` secret.
- French is Quebec usage (courriel, magasiner, fin de semaine; no space before ? ! ;).
- Every claim about Adobe/Google behaviour links an official source; docs must match what the
  code sends. Mock Edge proves client payloads only, not Adobe-side processing.
- External links in Markdown open in a new window automatically (rehype plugin).

## Check before pushing

```
npx astro build                      # fails on analytics convention breaks
npx wrangler dev --port 8787 &       # then:
npm run test:languages               # every page EN+FR, links, switch, twins
npm run test:purchase                # GA4/Adobe purchase payloads
npm run test:adobe                   # eVars/props on every Web SDK hit (uses lab.test)
npm run test:links                   # product page link names, EN = FR, Adobe link vars
npm run test:scroll                  # page scroll reach 25/50/75/100 → event11-14
npm run test:search                  # search on all three sites, EN+FR, result click names
```
(Playwright: `npm install --no-save playwright && npx playwright install chromium`.)
Commit as Mark Dykeman <mark.toronto@gmail.com>.

## Status (Nov 2026)

Structure follows Mark's site map: Basics, Process, Implementation artifacts, Data quality,
Case studies, Store, Media site, About.
- Home page: short intro → the implementation map (`<ImplementationMap colorBy="stream" table={false} />`, coloured
  by stream, dashed = not on the site yet, a linked list on phones) → "What the map shows" → demo sites → recently
  updated. Basics and Process are `hidden: true` in `sections.ts`: out of the menu and home page, pages still live
  (Process pages are reached from the map). A site-wide "Draft" notice sits above the header in `BlogLayout.astro`;
  remove it when Mark says the site is ready.
- Hidden from search while a draft (Mark's request, Nov 25): `siteMeta.hideFromSearch = true` in `src/config/tags.ts`
  makes every page `noindex, nofollow`; `public/_headers` adds the same `X-Robots-Tag` to all files. robots.txt still
  allows crawling on purpose (a crawler must fetch a page to see noindex). To go public: set the flag to false and
  delete `public/_headers`.
- Process: the implementation map (`/process/implementation-map/`) is the high-level page: requirements → SDR →
  four streams (platform setup, page and tag setup, procedure/documentation, maintenance). Every box links to its
  content and carries a status (live / partial or simulated / planned); keep the statuses honest when content lands.
  `/process/variable-setup/` compares variable setup in Adobe Analytics, CJA and GA4. The Adobe side (bridge script,
  mock Edge) is always described as a workaround for having no Adobe account. `/process/consent-handling/` is the consent standard
  (Web SDK defaultConsent/setConsent, Google consent mode, QA states); the banner itself is NOT built: the site still
  runs defaultConsent "in" and loads GTM with no consent defaults. Planned boxes with no page yet: permissions,
  engagement model, data monitoring, data alerts.
- Implementation artifacts: DONE (requirements, SDR + Excel, developer/business views,
  product-page spec with wireframe + link naming convention, data layer spec). Link names
  (`link_click` / `link clicked`, region:element:detail) are BUILT on the product page by
  `src/scripts/link-names.ts` (templates mark containers: data-region/-module/-position/-item-id;
  prop22+eVar22 name, prop23+eVar23 region, event5). The dev SDR page renders the script's source;
  `npm run test:links` checks EN = FR. Other store pages and the media site aren't named yet.
- SDR 1.4 (Nov 29): numbering renumbered into subject blocks (see the Adobe rule above and the Part A note below).
  SDR 1.3 (Nov 28): Mark's requirements BR-11..BR-21 imported from his Excel; new variables (article/video
  metadata as eVar31-49 + prop31-50, campaign, event6-8) are
  PROPOSED: designed, not sent. Building them needs data layer keys (media.author/subject/publishDate,
  content.characterCount) + bridge + GTM + tests. Sites are all / store-media / store / media.
- Page scroll reach is LIVE on every page (`trackPageScroll` in `src/scripts/scroll.ts`, loaded from Base.astro):
  page_scroll / page scrolled at 25/50/75/100% of the scrollable page → event11-14. Article body reading
  (`trackScrollDepth`, content scrolled, event3 proposed) is separate. Previous page percent viewed (our Web SDK
  version of getPercentPageViewed) is LIVE: scroll.ts saves {name, percentViewed, initialPercentViewed} in
  sessionStorage `lab-ppv`; Base.astro reads it into labPage.previousPage; bridge → prop7/eVar7 name,
  prop8/eVar8 percent, XDM `_markdanalytics.previousPage` (stands for the tenant ID). No extra hits.
- Site search is LIVE on all three sites (Mark calls the main site his "wiki"; site = all means wiki + store + media):
  `/search/`, `/shop/search/`, `/media/search/` (FR `/recherche/`). Index built at build time, searched in the browser.
  search / search performed → prop24 + eVar24 term, event9, event10 (no results); result clicks are link names in
  region `search`. The term is the visitor's words (not translated); emails/long numbers are sent as [redacted],
  and Base.astro rewrites the address to ?q=[redacted] before any tag reads it (keep both tests in step).
- Data quality: TODO: why QA matters; QA docs = spec tables + checked/date/method columns,
  quarterly cadence, automated checks listed, illustrative history; spider design page
  (build later, downloadable for visitors, possibly a Claude agent).
- About: résumé is live in both languages (no phone or email on the page; the contact form is the
  only route). "What I'm looking for" is a short draft for Mark to confirm. No PDF download yet.
- Blog header is two rows: logo left with Contact button + EN/FR top right (`.blog-tools`), menu
  below (`.blog-menu`). On the store and media site the Contact link is in the demo ribbon (`Base.astro`).
- Case studies: placeholder until Mark supplies content.

## Queued by Mark, NOT applied yet (wait for his "go ahead"; a Sonnet helper does the mechanical work, the main session reviews)

Mark is still reviewing the SDR on the branch preview and adding to this list. Remove this section once it's applied.

**Part A applied (Nov 29, branch `claude/modest-wright-453lyh`):** items 1 (renumbering), 2 (section = wiki/shop/media, new
`page.subsection`, `wiki:` page names, `SUBSECTIONS` build check), the expiry values of item 7 (documented in the SDR; the
bridge comments and design rules updated) and the live new variables (eVar4, eVar9 via new `page.urlClean`, eVar10, eVar21/prop21,
prop4, prop9) are done, in the bridge, GTM container (`site_subsection`, `page_url_clean`; `language_match` removed), tests, SDR 1.4,
both workbooks and the EN/FR docs. The language match variable is removed as on `page-name-site-prefix` (flag stays in the data
layer). Still proposed, NOT sent: ECID (eVar13/prop13), customer ID (eVar14), article name (32), video name (42) and the
article/video metadata. NOT done (Part B): items 3, 4, 5, 6, 8, the "Pair it with" column and the "Example on this page" column,
and the "Pair it with" / instances warnings. In the list below, the numbers are the NEW numbers.

1. **Renumber props and eVars into subject blocks; a prop and its eVar share a number** (blanks are fine):
   - Page 1-10: 1 page name, 2 page type, 3 site section, 4 site subsection (new), 5 reserved for a sub-subsection,
     6 page language, 7 previous page, 8 previous page percent viewed, 9 page URL without decoration (prop and
     eVar), 10 full page URL with decoration such as search terms and campaign IDs (eVar ONLY: a prop's 100 bytes would
     cut it short; prop10 stays blank). The built-in pageName stays the English page name, NOT the URL (Mark agreed).
   - Visitor 11-20: 11 browser language, 12 blank (language match is REMOVED as redundant: Mark's decision, as on
     the `page-name-site-prefix` branch; say why in the docs), 13 ECID (new, Proposed: lets analysts check a session holds
     across sites/CMSs/white-label partners; consent category analytics), 14 reserved for a customer ID (mandatory on
     the site, analytics category when sent to the tools), 15-20 blank.
   - Actions and finding things 21-30: 21 interaction (prop AND eVar: Mark says this is important), 22 link name, 23 link location, 24 search term,
     25 internal promotion, 26 product list, 27-30 blank.
   - Articles 31-40: 31 title (shown on the site), 32 name (internal working name, Proposed, optional), 33 ID, 34 author,
     35 subject, 36 published date, 37 title length, 38 article length, 39-40 blank.
   - Video 41-50: 41 title, 42 name (producer's metadata name, Proposed), 43 ID, 44 author, 45 subject,
     46 published date, 47 title length, 48 length in seconds, 49 length type, 50 milestone reached (prop only).
   - Fix the label slip: prop3 "Video name" and eVar18 "Video title" are today the same value (the displayed title).
   - Events keep their numbers. Live props/eVars change, so update the bridge, tests, every page (EN/FR), workbooks.
2. **Site section: option A, DECIDED.** Section says which site: `shop`, `media` or `wiki` (Mark: "it's not really a
   blog"). Subsection (4) is the next level, then a sub-subsection (5, reserved). On the main site the current sections
   (implementation, process, about...) move down to the subsection, and page names gain the site:
   `implementation:sdr` → `wiki:implementation:sdr`. This changes live values, the page-name rule and tests.
   The unmerged branch `page-name-site-prefix` (Nov 24, 5 commits) overlaps this queue. DECIDED by Mark: use the new
   `wiki` standard, not its `mda` prefix; remove language match as that branch did; interaction in a prop and an eVar
   as that branch did. Its link click proposal is superseded (built). Reuse its wording where useful, but don't merge
   it as is. Also DECIDED: carry over its
   "Example on this page" column for the business SDR (commit d13fc4b on that branch; Mark finds it useful).
3. **BR-10 reworded:** no information that directly identifies a person (name, email, phone, address, typed text);
   pseudonymous identifiers (ECID, customer ID) are allowed and must not be joined to identifying data inside the
   analytics tools. No mention of consent in BR-10.
4. **Consent standard page:** three categories as in OneTrust (mandatory, analytics, marketing). Declines analytics and
   marketing → neither Launch nor GTM is loaded; analytics only → tag managers load, only analytics tags fire; both →
   everything fires. The banner must live in page code, not in a tag manager.
   Before a choice, it depends on the visitor's location (Cloudflare gives the province) and the category. DECIDED by Mark:
   | Location                           | Analytics before a choice | Marketing before a choice |
   | Quebec, EU, elsewhere or unknown   | off until accepted        | off until accepted        |
   | Rest of Canada, United States      | on until declined         | on until declined         |
   | United Kingdom                     | on until declined         | off until accepted        |
   (UK split because the ICO's 2025 statistical-purposes exception covers analytics, not advertising. California is in
   the US row. Mark's view: GDPR reach over a Canadian site is untested in practice, but the EU stays opt-in.)
   Global Privacy Control: DECIDED, not treated as a decline; collect until the visitor declines on the banner.
   Consent choice event: DECIDED. Record the page name where the visitor accepts or declines. A decline is sent as an
   analytics event along with that page's page view, then tracking stops for later events and pages. (Only possible
   where tracking was on before the choice; in opt-in regions nothing is loaded, so a decline can't be sent.)
5. **Branch clean-up (task set by Mark; do it AFTER the batch is merged to main, and confirm the list with him before
   deleting anything).** As of Nov 29:
   - Already fully in main, safe to delete: `claude/contact-link-resume`, `homepage-map`, `implementation-map`,
     `restructure`, `wip/sample-specs`.
   - `page-name-site-prefix` (5 commits not in main): superseded once the batch lands; delete then.
   - `feature/bilingual-web-sdk-workflow` (1 commit, open PR #3 "paired Web SDK guides"): Mark's own; NOT superseded.
     Ask him whether to merge PR #3 or close it. Don't delete.
   - `claude/modest-wright-453lyh`: this session's branch; delete after its PR is merged.
6. **Business user SDR: "Which page name do I use?" guidance** (three page names: built-in pageName, prop1, eVar1).
   Proposed, wording NOT yet confirmed by Mark: prop1 for traffic (page views, paths, entries, exits); eVar1 for
   conversions and actions; built-in Page is populated so default reports are readable but not used for analysis (in
   Mark's last role it "produced unusual results"; ask him what, and word the guidance around it).
   DECIDED by Mark, must be stated clearly: eVar1 must NOT be used with Instances or Occurrences. It is set on every
   hit (page views and every interaction), so those counts never represent anything meaningful. Pair it with a
   success event (orders, cart adds, link clicks, searches) instead; for page views use prop1. Also DECIDED: the same
   warning goes on every eVar sent on every hit (page type, section, subsection, page language, URLs, browser
   language), and once as a general rule at the top of the business user SDR.
7. **Expiry changes (Mark):** eVar1 page name = Never expires (was Hit; it is still set on every hit, so numbers are
   the same except that a hit without a page name inherits the last one). ECID (13) and customer ID (14) = Never
   expires. DECIDED: the other every-hit eVars (type, section, subsection, page language, URLs, browser
   language) are also Never expires. DECIDED: the campaign tracking code, the article eVars and the video eVars are also
   Never expires. Mark's principle, to state in the SDR design rules: keep the implementation's definition broad and
   let the analyst narrow it in Workspace with attribution models and lookback windows (Attribution IQ). Note in the
   business SDR that the last article/video/campaign keeps credit until replaced. DECIDED: link name, link location and
   search term stay Visit (on a second visit they shouldn't apply); internal promotion becomes Never expires (Mark:
   marketers like things to get as much credit as possible; the analyst can narrow it in Workspace).
   Product list eVar (26): stays the standard method, expires at Purchase (Mark confirmed).
   Update the SDR design rules, CLAUDE.md "Adobe" rule and bridge comments, which all say Hit expiry.
   The "Pair it with / Don't pair it with" column for the business SDR is under discussion (Mark asked for it; wording
   of each row to be reviewed by him; eVar1 pairs with actions that happen on many pages, not orders or searches).
8. **SDR note near the top (Mark agreed):** these are demo sites sharing one domain. In production each would be on
   its own domain with its own report suite, so cross-site credit (a news story credited with a store order) and a
   shared ECID would not happen without cross-domain identity. The SDR is the shared standard all three sites follow.

