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
| Mobile app columns on each SDR row (`mobile`: scope, source, call, notes, status) and the web-vs-app comparison (`mobileComparison`) | `src/data/sdr.json` → full SDR page (`SdrTable view="full"` and `view="mobile"`) and the Excel SDR (SDR columns M to Q, Mobile sheet). All proposed; no `check` rules, since nothing is sent |
| Spec wireframe (numbered, EN/FR) | `python3 scripts/build-wireframes.py` → `public/images/specs/` |
| Implementation map (diagram + status table, EN/FR) | `src/components/ImplementationMap.astro` (edit `STREAMS`; each box has a status and a link) |
| Old URL → new URL | `public/_redirects` |
| SDR compliance checker (rules, journeys, report) | `tools/sdr-check/` (README there); a row's optional `check` in `src/data/sdr.json` becomes the "Check rule" column (L, after Status) in the Excel SDR, followed by the five mobile columns (M to Q); agent: `.claude/agents/sdr-auditor.md` |
| Sitemap, RSS, llms.txt | generated from sections via `src/lib/indexable.ts`; no manual edits |

Adding a page = one Markdown file per language (+ an `FR_SEGMENTS` entry). Hubs, home cards,
sitemap, RSS and llms.txt update themselves. Template: `src/content/pages/_page-template.md`.

## Rules (the site is a portfolio; it must practise what it preaches)

- **Every analytics value is English**, whatever the page language (page names, titles,
  products, link names, video titles). Only the address is in the page's language.
  `page.language` / `user.browserLanguage` let analysts split languages.
- **Adobe:** eVars describe context and go on EVERY hit (eVar1 page name, eVar2 type, eVar3 site section = wiki/shop/media,
  eVar4 subsection (`none` when the page has none, so nothing carries over: Mark's decision Nov 29), eVar6 page language, eVar9 URL without decoration, eVar10 full URL, eVar11 browser
  language; Never expires, Most recent: keep the definition broad, the analyst narrows it in Workspace with attribution models and lookback
  windows). Never read Instances or Occurrences of an every-hit eVar (the business SDR says so); eVar1 is for actions that happen on many
  pages, prop1 for traffic. A prop and its eVar
  share a number (blocks: 1-10 page, 11-20 visitor, 21-30 actions/finding things, 31-40 articles, 41-50 video). Props count things
  on their own hit: page views prop1 name, prop2 type, prop3 section, prop4 subsection, prop9 clean URL; other hits prop21 +
  eVar21 interaction (Hit expiry), prop22/eVar22 link name, prop23/eVar23 link location, prop41 video title. There is NO language
  match variable: it stays in the data layer only (a segment on eVar6 + eVar11 finds matches and mismatches). Page names start with
  the site: `wiki:implementation:sdr`, `wiki:home`, `shop:cart`, `media:article:<slug>`; `page.subsection` is the next level.
- **Links:** names are English and identical in both languages (`region:module:detail`, see the product page spec section 4);
  prose links are named by destination; files and other sites send their own events (event17, event18). Never name a link from French text.
- **GA4 purchase `value`** = sum of price × quantity (no tax/shipping). Adobe XDM
  `order.priceTotal` includes tax and shipping.
- Nothing that directly identifies a person in data layers or analytics (BR-10: no name, email, phone, address, text typed into a form; the site search term is the one stated exception, filtered first: Mark's decision Nov 29);
  pseudonymous IDs (ECID, customer ID) are allowed and must not be joined to identifying data in the tools. Contact address lives only in the `CONTACT_TO` secret.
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
npm run test:wikilinks               # wiki link names (home, content page, hub; EN = FR), download and outbound events, Adobe vars
npm run test:content                 # story article eVar31-38 / video eVar41-49 / event1-3, 8, 15, EN = FR, GA4 data layer (~25 s)
npm run test:campaign                # cid campaign code, promotions (event6/7, eVar25), contact lead (event4; no mail is sent)
npm run test:adoberules              # Adobe's rules for hit type, the one events list and products with no event, on every store hit
npm run test:navhits                 # clicks that LEAVE the page still deliver their hit (needs port 443 for a local HTTPS Edge)
npm run test:maplinks                # implementation map: desktop diagram (SVG) and phone list send one hit each, same name, right destination; statuses, GA4 table, home trail
node --test tools/sdr-check/         # SDR checker unit tests (no site needed)
npm run test:sdrcheck                # same, plus the checker against a deliberately wrong SDR (needs the site up)
npm run check:sdr                    # SDR compliance checker on the local site; report in tools/sdr-check/out/
```
(Playwright: `npm install --no-save playwright && npx playwright install chromium`.)
Commit as Mark Dykeman <mark.toronto@gmail.com>.
Name branches for what they hold (`claude/ga4-approach-map`), not with random words. If a session's setup fixes the branch name, push there and tell Mark; offer to rename.

## Status (Nov 2026)

Structure follows Mark's site map: Basics, Process, Implementation artifacts, Data quality,
Case studies, Store, Media site, About.
- Home page: see "Homepage redesign" below (island banner with six steps → what's covered so far → demo sites →
  recently updated → contact). Basics and Process are `hidden: true` in `sections.ts`: no menu item of their own, pages still
  live. For findability (Mark, Nov 29) the Process pages are listed one by one in the Implementation drop-down, and
  Data quality has a drop-down with its three pages: add a new page of either kind to `SUBMENUS` by hand. A site-wide "Draft" notice sits above the header in `BlogLayout.astro`; remove it when Mark says so.
- Search engines and AI readers: the site was hidden from search Nov 25-29 (`noindex, nofollow` on every page plus an
  `X-Robots-Tag` header in `public/_headers`). Mark lifted it on Nov 29 ("it was always meant to be temporary"):
  `siteMeta.hideFromSearch = false` in `src/config/tags.ts`, `public/_headers` deleted. While hidden, OpenAI's reader
  stopped fetching the site (0 requests in Cloudflare's AI Crawl Control). The demo store, the news site and the
  contact page stay `noindex` by design; robots.txt allows crawling. To hide again: set the flag to true and restore
  `public/_headers` from git history.
- Adobe Tags page (Dec 10, EN/FR): `/process/adobe-tags-data-elements-and-rules/` covers data element types and setup, Web SDK
  rules (Update variable + Send event), the classic Analytics extension, rules best practices and testing. Its "Data elements"
  and "Rules" headings are the targets of those two map boxes (FR slugs `éléments-de-données`, `règles-pour-une-propriété-web-sdk`),
  so keep the headings if you edit. The DevTools page has a "Use the console" section (`_satellite.setDebug`, `alloy("setDebug")`).
- Visual intros (Dec 10, SAMPLE for Mark's reaction, not merged): `/process/adobe-attribution-at-a-glance/` (FR `attribution-adobe-en-un-coup-doeil`)
  is the first "visual intro" to an Adobe docs topic: a map (`src/components/AttributionMap.astro`, Adobe's own example journey; rows marked * are
  worked out from Adobe's definitions) plus a checklist (`src/components/DocChecklist.astro`, reusable: each item links the exact Adobe page it
  summarizes). Not a replacement for the docs. Listed in the Adobe Analytics fly-out. Next topics on Mark's shortlist wait for his yes on the format.
- Process: the implementation map (`/process/implementation-map/`) is the high-level page: requirements → SDR →
  four streams (platform setup, page and tag setup, procedure/documentation, maintenance). Every box links to its
  content and carries a status (Dec 8: `<ImplementationMap platform="both" />` on the map page draws streams 1-2 in Both/Adobe/Google lanes from each box's `platform`, with a Platform column in the status table; the Adobe and GA4 approach pages stay as separate platform maps, Mark's decision. Dec 7, four: live "On this site" / simulated / partial "Partly built" / planned; keep the statuses honest when content lands). Simulated = works through a stand-in because Mark has no Adobe account (datastream, Web SDK extension, data elements, rules); Partly built = some of it exists. The map page explains all four, EN and FR.
  `/process/datastreams/` (FR `flux-de-donnees`, Dec 2): what a datastream is, 8 setup steps as a linked diagram
  (`src/components/DatastreamSetup.astro`: decision + pitfall per step, each step links Adobe docs), pros/cons, pitfalls table, credited sources.
  `/process/variable-setup/` compares variable setup in Adobe Analytics, CJA and GA4. The Adobe side (bridge script,
  mock Edge) is always described as a workaround for having no Adobe account. `/process/consent-handling/` is the consent standard
  (Web SDK defaultConsent/setConsent, Google consent mode, QA states); it now records the rule this site will follow (categories, location defaults, GPC, consent choice event);
  the banner itself is NOT built: the site still runs defaultConsent "in" and loads GTM with no consent defaults. Planned boxes with no page yet: permissions,
  engagement model, data alerts. Data monitoring is "partial": it links to the SDR compliance checker (run by hand;
  scheduled runs and checks of collected data are not built).
- Google Analytics approach (Dec 4): `/process/google-analytics-approach/` (FR `approche-google-analytics`) draws the same map for GA4 and
  Tag Manager (`<ImplementationMap platform="ga4" list />`; `GA4_STREAMS` in `ImplementationMap.astro`). The Implementation menu is grouped by
  platform: Adobe Analytics is a fly-out (approach, Web SDK workflow, Datastreams, Adobe-side settings), Google Analytics is a direct link
  (one page; give it a fly-out when GA4 has a second page). Map props: `table` (status table, id `imap-status-table`) and `list` (phone list;
  default = no table); the SVG description says "table" only when there is one. A step with no page shows its own status in the phone list.
  The home trail's "The approach" stop links both approaches (this replaced Mark's label "Review the high-level plan": confirm with him).
  The click tracker (`link-names.ts`) and the bridge's navigation hold read SVG anchors by attribute (an SVG anchor's `.href` is an object).
- Implementation artifacts: DONE (requirements, SDR + Excel, developer/business views,
  product-page spec with wireframe + link naming convention, data layer spec). Link names
  (`link_click` / `link clicked`, region:element:detail) are BUILT on the product page by
  `src/scripts/link-names.ts` (templates mark containers: data-region/-module/-position/-item-id;
  prop22+eVar22 name, prop23+eVar23 region, event5). The dev SDR page renders the script's source;
  `npm run test:links` checks EN = FR. The same script now runs on every WIKI page (`BlogLayout`) and on every store
  page (`ShopLayout`; only the header and footer carry regions there besides the product page); the news site is not
  switched on. Wiki regions: `header` (logo, `header:nav:{english label}`, drop-downs add `data-group` levels, e.g.
  `header:nav:implementation:implementation-artifacts:sdr`; caret buttons are `data-link-skip`), `footer`, `home`
  (`home:trail:{n}:{text}`, modules `demo-sites`, `recent`, `contact`) and `body`. Text of content pages is named by DESTINATION
  (`data-link-by="destination"` on `.post-body`, hub lists, breadcrumb, sitemap, notes): internal `body:link:implementation-sdr`
  (English path, same in FR), hub list `body:hub:…`, file `body:download:markdanalytics-sdr-xlsx` (language ending dropped),
  other site `body:exit:experienceleague-adobe-com-docs` (host + first path part, a `/en/` or `/fr/` folder skipped). A file
  or other-site click sends its OWN event instead of `link_click`: `file_download` / `file downloaded` (event17, XDM type
  download) and `outbound_click` / `exit link clicked` (event18, XDM type exit), both also with event5 and prop/eVar22-23.
  Same-page anchors are not tracked. `npm run test:wikilinks` checks all of it; SDR 1.6, data layer spec 1.7.
- Adobe-side settings page (Nov 29, version 0.1 DRAFT, Mark has not read it yet): `/implementation/adobe-side-settings/`
  (FR `reglages-cote-adobe`): processing rules (none, and why), datastream, expiry, event types, merchandising, marketing
  channels, classifications, bot rules, internal URL filters, purchaseID, VISTA, currency; "Still to decide" list; a
  Google-side note (custom dimensions, Enhanced measurement duplicates). A design only: no Adobe account. Every Adobe link
  was fetched and returned 200 in EN and FR. No Excel sheet for it yet.
- SDR 1.5 (Nov 29): business view has "Which page name do I use?", an every-hit eVar warning, a "Don't pair it with" column
  (optional `avoid` {en, fr} per row in sdr.json; blank when none; the xlsx business sheet mirrors it) and an "Example on this page"
  column (SdrTable.astro `here`/`varies`); BR-10 reworded; event16 consent choice proposed; demo-sites note on the SDR page and
  the workbook About sheet. A row may also carry `purpose` {en, fr} to override the developer view's reason.
  SDR 1.4 (Nov 29): numbering renumbered into subject blocks (see the Adobe rule above).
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
- Data quality, Mark's plan for Sunday Nov 29 (said Saturday night): work on the Data quality sub-menu, and build
  an AGENT people can use to monitor data quality on, in theory, any site. His vision: upload an SDR, the agent checks
  a website against it for compliance, and lists the items that need fixing. Starting points already in the repo:
  `src/data/sdr.json` (machine-readable SDR), the Excel export, the Playwright tests in `tests/` (they already crawl
  pages and compare what is sent with what is expected), and the Event log. Scope it with him first: interview is
  Monday, so a first version that checks the demo sites against this SDR, plus a page explaining it, is realistic.
- SDR compliance checker (Nov 29): `tools/sdr-check/` (Node + the pre-installed Playwright; read-excel-file reads the
  Excel SDR). Reads the SDR as JSON or Excel, crawls pages and runs journeys (`journeys/markdanalytics.json`), records
  data layer pushes and Adobe Edge / AppMeasurement / GA4 requests, writes report.json/md/html (FAIL, PRIVACY, WARN).
  `check` rules are on the live rows of `sdr.json`, taken from `websdk-bridge.js`; keep them in step when the bridge
  changes. PROVEN: this site's demo store, news site and wiki through the mock Edge (sample report
  `public/downloads/sdr-check-sample-report.html`, page `/data-quality/sdr-compliance-checker/`); unit tests with
  fixture strings for the parsers; a run against a deliberately wrong SDR. Latest run (Nov 29, 15 pages + 10 journeys incl. wiki link clicks, 192 Adobe hits): FAIL 0, PRIVACY 0, WARN 2, PASS 43 (runs vary: navigation-adjacent hits sometimes show as WARN or FAIL).
  The checker hands the SDK's https://host/ee/ calls to the site over http (the SDK always calls https; nothing listens) and
  ignores a repeated requestId; without that a failed keepalive/beacon looked like a doubled hit. Remaining WARNs: language
  switched / link clicked on clicks that navigate at once (Playwright does not always report a beacon sent as a page closes).
  `SDR_CHECK_URL` points the e2e test at another port NOT proven: real Adobe or GA4 endpoints
  (unreachable here), other sites, SDR rows vs GA4 parameters (GA4 hits are parsed and privacy-scanned only), consent
  banners. Agent wrapper `sdr-auditor` + `tools/sdr-check/AGENT.md` convert any SDR layout; no LLM is called from code.
  The Data quality menu item is still Mark's to do.
- Data quality: TODO: why QA matters; QA docs = spec tables + checked/date/method columns,
  quarterly cadence, automated checks listed, illustrative history; spider design page
  (build later, downloadable for visitors, possibly a Claude agent).
- About: résumé is live in both languages (no phone or email on the page; the contact form is the
  only route). "What I'm looking for" is a short draft for Mark to confirm. No PDF download yet.
- Contact form is LIVE (Nov 29): `CONTACT_TO` secret set on the Worker, destination address verified, Cloudflare
  Email Sending onboarded for markdanalytics.ca. Mark tested it and the email arrived. Confirmation promises a reply
  within 24 hours.
- GA4 is LIVE (Nov 29): until then the published GTM container `GTM-NM7SRRNT` was an empty version 1 (tags imported a month
  earlier were never published), so nothing reached GA4. Mark imported `gtm/markdanalytics-ga4-container.json` and published
  version 2 (13 tags, 12 triggers, 44 variables). Checked on the live site from this workspace: page_view, page_scroll,
  scroll_depth, link_click, file_download, outbound_click, language_switch, search arrive at `G-5D6JRL0L61` with their
  parameters and return 204. When the container file changes, Mark must re-import AND Submit > Publish in GTM. Not checked:
  the reports inside GA4, custom dimensions (Mark registers them), purchase events on live, and the other events' parameters (only page_view was captured after the Dec 5 publish; see the audit section). GA4 Enhanced measurement also sends its own `scroll` (90%) and `view_search_results` beside ours. PROVEN Dec 6 in GA4 Explore (Nov 6-Dec 3, Event name x Outbound x Link URL): Google's `click` (outbound = true) and our `outbound_click` carry the SAME three Adobe docs URLs, 1 each, so every outbound click is counted twice; `scroll` (33) sits beside our `page_scroll` (200). RECOMMENDED to Mark, NOT yet confirmed done: turn off Outbound clicks and Page scrolls (and File downloads after a DebugView check: Google's `file_download` has our event's name, so a click on the sample report may produce two; `form_start` has the same doubt) in the web data stream's Enhanced measurement. Past data stays doubled. GA4 truncates Link URL to 100 characters in reports in both events (audit finding 30, open). The GA4 map's Enhanced measurement box stays `planned` until Mark says it is done. Not seen in that range: `search`, `view_search_results`, video_complete, remove_from_cart.
  The cloud environment "markdanalytics" allows markdanalytics.ca and Google's tag hosts, so live checks work from here.
- Blog header is two rows: logo left with Contact button + EN/FR top right (`.blog-tools`), menu
  below (`.blog-menu`). On the store and media site the Contact link is in the demo ribbon (`Base.astro`).
- Case studies: placeholder until Mark supplies content.

## SDR 1.9 (Dec 7): mobile app columns (all PROPOSED)

Mark has no mobile approach on the site yet, so SDR 1.9 sketches one. Every row of `sdr.json` has a `mobile` object (scope both/web/app, source, call, notes, status
proposed/na, EN + FR); six new rows (eVar15-18, event19, event20: all but eVar15 are app-only) answer BR-22; `mobileComparison` is the web-vs-app table. Shown on the SDR page
(five columns + "Mobile app (proposed)" section) and in both Excel workbooks (SDR columns M-Q, Mobile sheet). No `check` rules: nothing is sent. Mark read the French and clicked the
three Adobe Mobile SDK links (install, lifecycle, consent) on Dec 7: fine. The offline-behaviour row is deliberately "to be confirmed": the batching and FAQ pages did not support
the claim, and `developer.adobe.com` is not reachable from the build environment. The site says web analytics only; mobile notes are planned, not started (scope note on the implementation map page only).
Wiki data layer trimmed Dec 7: `content.tags`, `platform`, `updatedDate`, `wordCount` removed (nothing read them); `category` kept (GA4 reads it).

## SDR 1.7 (Nov 29): proposed rows built (helper session)

LIVE now, with `check` rules: article eVar31-38 + prop31-38 (news story pages only: eVars on every hit, props on the page view;
`content.name`, `content.characterCount` are new keys from `src/data/articles.ts`), event3 (article read: first `content scrolled` at 75
on a news story), video eVar41-49 + prop42-50 (prop41 as before), event1, event2, event8 (`media.secondsWatched`: seconds actually
played, a seek jump does not count, left out when under 1), event15 (video length on start), prop50 (10/25/50/75/90 on milestones, 100 on
`media complete`: video.ts now sends milestone 100 there), campaign (`?cid=` read in `Base.astro`, valid = `^[a-z0-9-]{1,100}$` with no run of 6+
digits; sent on that page view only; a personal-looking value is also redacted from the address), eVar25 + event6 + event7 (the
store's promotion pushes already existed; only the bridge mapping was missing), event4 (the contact page already pushed `form submitted`).
GA4 side: the Google tag config and the video tag in `gtm/build-container.py` carry the new parameters; title length and video length
type are custom JavaScript variables in the container (tag management). Tests: `test:content`, `test:campaign`. The checker gained
`every-hit?path=value` style narrowing (rules.mjs, evaluate.mjs) and a `stub` journey step.
STILL PROPOSED: eVar26 (product list, merchandising): not built because this site sends eVars in `data.__adobe.analytics`, which has no
per-product value, and the repo has no sourced documentation for carrying a merchandising eVar in product syntax through the XDM
`productListItems`; eVar13/prop13 (ECID), eVar14 (customer ID), event16 (consent choice) as before. Untested here: the GTM container itself
(only the JSON and its two custom JavaScript functions are checked), and anything Adobe or Google does with the hits.
Dev server note: `wrangler dev` answers video requests without Range support, so the seek bar does nothing there; `test:content` serves ranges
itself, and the checker's full-length video journey simply waits 33 s.

## Applied Nov 29 (what is still open)

Mark's queue (renumbering, wiki/shop/media sections, expiry values, BR-10, consent standard, page-name guidance,
"Don't pair it with" and "Example on this page" columns, demo-sites note) is applied on branch `claude/modest-wright-453lyh`
(SDR 1.5, business requirements 1.2). Open items only:

- **Consent banner: designed, not built.** `/process/consent-handling/` now holds the rule (three categories, what loads,
  defaults by location, Global Privacy Control = marketing off everywhere, analytics unaffected (see the audit section), consent choice event, identifiers). Nothing in it is built: the site
  still runs `defaultConsent: "in"` and loads GTM with no consent defaults. ECID (13), customer ID (14) and the consent choice
  event (event16, "Consent choice") are PROPOSED rows in the SDR, not sent.
- **Mark has not yet confirmed the wording** of the "Which page name do I use?" guidance and the "Don't pair it with" column
  (`avoid` field per row in `sdr.json`). He reviews them on the preview. The built-in Page reason ("produced unusual
  results" in his last role) is still to be asked of him.
- **Branch clean-up (task set by Mark; do it AFTER the batch is merged to main, and confirm the list with him before
  deleting anything).** As of Nov 29:
  - Already fully in main, safe to delete: `claude/contact-link-resume`, `homepage-map`, `implementation-map`,
    `restructure`, `wip/sample-specs`.
  - `page-name-site-prefix` (5 commits not in main): superseded once the batch lands; delete then.
  - `feature/bilingual-web-sdk-workflow` (1 commit, open PR #3 "paired Web SDK guides"): Mark's own; NOT superseded.
    Ask him whether to merge PR #3 or close it. Don't delete.
  - `claude/modest-wright-453lyh`: this session's branch; delete after its PR is merged.

## Homepage redesign (APPLIED to `src/pages/index.astro` on the branch, Nov 29; history of the decisions below)

Applied: headline "A Field Guide to Digital Analytics" (Title Case in English, at Mark's request; French keeps
sentence case, as French titles do); the Vancouver Island banner with six steps (1 Gather
requirements, 2 The approach, 3 Step by step, 4 Solution design, 5 Specifications, 6 See it running), no button, no
mainland, no data layer panel; "What's covered so far" above the demo sites; closing Contact line. The three goals and
"Done So Far" moved to the About page ("Why I built this site"). Island outline/route come from
`scripts/build-island-map.py` (paste its JSON output into the constants at the top of index.astro). Still open: the
pet characters idea (on hold), the status table vs sentence, the browser-tab tagline, the sentence above the demo sites.

Mark finds the homepage clunky, wordy, and unclear about what to do. Audience: a hiring manager who is a fellow
practitioner. Agreed so far (mock-up lives in a scratch worktree, so rebuild it from this list if the session is lost):
- Headline: "A field guide to digital analytics" (Mark's choice, Nov 29; replaces "Digital Analytics: Practices &
  Approaches"; FR "Guide de terrain de l’analytique numérique"). The browser-tab tagline in `src/config/tags.ts` still
  has the old wording; ask Mark whether it should match. Opening: "I'm Mark, a digital analytics practitioner.
  This site shows how I would run an implementation, from business requirements to tested tags, on two demo sites
  you can inspect." (no last name, no "Adobe"). One button: "Start with the approach".
- Three side-by-side link blocks (Mark prefers these to tiles and to stacked rows): Approaches (Adobe Analytics
  approach = high level; Web SDK implementation workflow = detailed), Main artifacts (business requirements, SDR),
  Sample specifications (data layer spec, product page spec). Spelling: "artifacts".
- "What's covered so far" ABOVE the demo sites, with Mark's line: "The work so far has largely focused on Adobe
  Analytics. GA4 variables are included in the SDR. Detailed build-outs and step-by-step approaches for GA4 and CJA
  are to come." Demo sites and Recently updated keep their content. Closing "Looking to talk?" + Contact.
- The three personal goals and "Done So Far" move to the About page.
- Hero image: Mark wants it whimsical, appealing and fun (he has a sense of humour). Chosen direction: an illustrated
  journey through the site (trail map, stops link to pages). Layout of the top is still being worked out.
- IDEA ON HOLD (Mark said "hold this idea, don't start"): little characters for each site section, based on Mark and
  the pets he's had: a chocolate lab, a black and white husky, and three cats (two black domestic short hairs, one
  male and one female, and a gray medium-hair cat).
  Mark sent reference photos (not stored in the repo; ask before storing). What to draw from them: the husky is mostly
  black with tan eyebrow spots and cheeks, cream chest and legs, long feathery coat, ears tipped over, big open smile,
  blue harness; the chocolate lab is deep brown, sturdy, standing alert at a lake's edge; the gray cat is a soft
  gray-brown tabby, medium fur, tufted ears, pale chin, pink nose, green-gold eyes, calm stare; the two black cats
  are sleek, all black, bright yellow eyes, lying side by side (a double act). Pet names not yet given.
- Latest hero mock-up (v12, saved in `mockups/homepage-v12-island.astro.txt`; generator `scripts/build-island-map.py`):
  ONE full-width picture of Vancouver Island (Mark lives there; his interviewer on Monday Nov 30 lives in Vancouver).
  The six steps are a dotted trail from Port Hardy to Victoria: 1 The approach (Port Hardy), 2 Step by step
  (Campbell River), 3 Requirements (Tofino), 4 Solution design (Parksville), 5 Specifications (Nanaimo), 6 See it
  running (Victoria). NO town names on the map: each stop shows its icon, number, step name and links. Short opening
  + button in the top-left corner of the picture; a whale and a small tag character for fun. On phones: text, a small
  map, then the stops as a list (needs polish: the small map leaves white gaps). Mark liked the earlier plain trail
  (v10) and asked for the trail to be put on the island. He called the island version "cute" and asked for three
  changes, now in the saved mock-up: no "Start with the approach" button (it duplicated stop 1), no mainland, and the
  line "Follow the implementation steps down Vancouver Island, which is my home." NOT applied to the real page yet.
  STEPS as of Sunday Nov 29 morning (Mark's edit; supersedes the order above): 1 Gather requirements (Business
  requirements), 2 The approach (Review the high-level plan), 3 Step by step (Review the Web SDK workflow), 4 Solution
  design (SDR), 5 Specifications (Data layer, Product page), 6 See it running (Demo store, Demo news site). He also
  floated "Now start the work" as a label; ask where it belongs. Headline "A field guide to digital analytics".
  Mark approved the big banner (Nov 28 evening, his time) and said the next thing to work on is THE STEPS themselves
  (the six stop names/links). Pick up there. His interview is Monday Nov 30; Sunday is the working day. Plan for
  Sunday: 1 the steps, then apply the homepage to the preview; 2 he reads the newly worded pages (business user SDR,
  consent page); 3 his content edits; 4 merge to main and check the live site; 5 branch clean-up if time allows.
  Still to fix before live: phone layout of the map (small, white gaps), the wrapping Web SDK link at stop 2, and
  moving the three goals + "Done So Far" to the About page. Open questions: keep the status table or only the
  sentence under "What's covered so far"; keep the sentence above the demo sites; match the browser-tab tagline.

## Outside audit against Adobe and Google documentation (Nov 29, by ChatGPT at Mark's request; 31 findings)

Mark uploaded the audit in the session (not stored in the repo). Findings 01-20 were read; 21-31 NOT yet read. The top three
were checked against Adobe's pages and are correct. Rules that came out of it, now enforced by `npm run test:adoberules`
(`tests/check-adobe-rules.cjs`) and by the checker's parser (`tools/sdr-check/lib/parsers.mjs`, which reports them as FAIL):
- ONE events list: when `data.__adobe.analytics.events` is present Adobe drops XDM-derived events, so every event of a hit,
  commerce ones included (prodView, scAdd, scRemove, scView, scCheckout, purchase), goes in that list.
- A hit with a page name or URL and NO `web.webInteraction.type` is a PAGE VIEW to Adobe. Every non-page-view hit, commerce
  included, carries an interaction type. On a link event Adobe nulls the page name, so `pageName` is a page-view variable
  (its SDR check rule is `page-view`; eVar1 carries the name on every hit).
- Products with no event count a Product View: hits with products and no event send `products: ''` in the data object.
- Purchase XDM: payment values mapped to XDM's list (`ADOBE_PAYMENT_TYPE` in commerce.ts); shipping charge at
  `commerce.shipping.shippingAmount`, not on the order.
FIXED: 01, 02, 03, 07, 16 (event8 now `media.secondsWatched`), 20 (GA4 container published). DECIDED by Mark: 04 (keep sending the search term; BR-10 now states it as an exception with the remaining risk). 05 (Mark chose A: keep "nothing more is sent after a decline"; the consent page now says a decline after tags loaded needs the tags BLOCKED, not just a consent update; still a design). 06 (Mark, final choice Nov 29 after trying "overrides everything": GPC is a decline of MARKETING only, everywhere, and for marketing it overrides the location table and the banner; analytics is unaffected and follows the table and the banner; honoured in every region although only some US state laws give it force; design only, banner not built). 09 (Mark chose A: a page with no subsection sends `none` in eVar4 and prop4; Adobe side only, GA4 parameters do not persist; SDR 1.8). Wording corrections APPLIED
(08, 10, 11, 12, 14, 17, 18, 19, 21-29, 31; Google links in them were not reachable from here, so unverified). OPEN, code:
13 (promotions sent to GA4 with no item), 15 (a link name can carry over to a later ecommerce event in GTM), 30 (100-character
limit should be bytes). ALSO FOUND Nov 29 on the live site, FIXED AND CONFIRMED LIVE Dec 5 (Mark re-imported and published; see below): the GA4
page_view carried none of the Google tag's parameters and the browser tab title, because the Google tag fired on the built-in
Initialization trigger, which runs BEFORE Tag Manager reads what is already in the data layer, so every `page.*` variable was
empty. It now fires on the custom event `page_data_ready`. Proven by serving the published container to a test browser both
ways (GA4 requests stubbed). Rule: never read data layer variables in a tag on Initialization. CONFIRMED Dec 5 on the live site, EN and FR pages: the page_view now carries `ep.page_name`, `page_type`, `site_section`, `site_subsection`, `page_url_clean`, `site_name`, `site_environment`, `login_status`, `page_language` (en-CA / fr-CA), `browser_language`, `content_*`; `page_title` travels in `dt` (English page name on both languages, not the tab title). How it went wrong: the first import left the Google tag on the Initialization trigger (the served `gtm.js` showed rule `gtm.init`); the fix was setting its trigger to `CE - page_data_ready` in the workspace AND clicking Submit > Publish (an edit in the workspace is not live). Check what is live with `curl 'https://www.googletagmanager.com/gtm.js?id=GTM-NM7SRRNT'` (cached up to 15 minutes, `max-age=900`) and look for `page_data_ready`. Only `page_view` was re-captured; other events and GA4's own reports are unchecked. Lesson: the browser tests and the mock Edge prove what is sent, never how Adobe counts it;
check every mapping decision against Adobe's hit-type, events and products pages.

## Found by the SDR checker on this site (Nov 29; 1 and 2 fixed Nov 30)

1. FIXED for link clicks (Nov 30; was "changed, not proven" on Nov 29). A click that leaves the page could lose its hit.
   Three layers: (a) the bridge sends every event except the page view with `documentUnloading: true`, so the Web SDK uses
   sendBeacon; (b) the mock Edge (`src/worker.ts`) sets an identity cookie the SDK can decode, since before that it fetched an
   ECID before EVERY event and never used sendBeacon (a real Adobe Edge sends a valid cookie, so this was a flaw of the
   stand-in only); (c) NEW Nov 30: a plain same-tab link click that produced a hit is held (400 ms at most, usually a few ms)
   until the SDK has handed the request over (`window` click handler in `public/lab/websdk-bridge.js`, after the page's own
   handlers; new tab, modifier keys, downloads, other sites, same-page anchors and clicks already handled with
   preventDefault are not touched). `tests/check-navigation-hits.cjs` (`npm run test:navhits`) clicks links that leave the page
   WITHOUT blocking navigation and counts, on a local HTTPS Edge, the requests that arrive. Measured Nov 30 at 0 ms page
   latency (the raw race), 10 runs per scenario: with (a)+(b) only, 4, 6, 8, 3 and 2 of 10 arrived (store menu link,
   language switch on product page, language switch on wiki page, wiki menu link, wiki body link); with (c) added, 10 of 10 in
   every scenario; at the default 100 ms, 10 of 10. NOT covered: navigations that are not link clicks (form submits, script
   redirects), e.g. checkout step. Measured against a stand-in Edge on localhost, not against Adobe.
   `npm run check:sdr` passes `--block-collection`: without it the Edge calls to https://lab.test are not answered, and the
   plain run was flaky (2 FAILs on the scroll events event13/event14 in one run, 0 in the next; earlier it also saw
   duplicate hits from SDK retries). With it, three runs in a row were clean.
2. FIXED (Nov 30). `channel` (XDM web.webPageDetails.siteSection, built into every hit's page details) is a row in the SDR
   (Adobe `channel`, same value as eVar3, with a check rule). Workbooks regenerated from the merged SDR and recalculated.
3. RESOLVED (Nov 29, from the audit): Adobe nulls the page name on link events, so pageName is a page-view variable; the SDR row and its check rule say page views.

## Review of the GA4 approach and navigation (Dec 4, by ChatGPT; checked and applied by Claude)

Source: `2026-12-04-navigation-and-ga4-review-for-claude.md` (Mark's notes, not in the repo), 8 findings on branch `claude/clever-newton-f4frme`.
FIXED Dec 4 (1-5), tested by `npm run test:maplinks` and `test:wikilinks`: 1 home trail links both approaches and the "to come" copy now says
what exists; 2 the desktop diagram's SVG links were not tracked at all (0 hits; the phone list sent 2): fixed in `link-names.ts`, and the bridge's
navigation hold needed the same fix or it would have navigated to a garbage address; 3 duplicate Google Analytics menu entry removed; 4 phone list
shows each unlinked step's real status, and the instruction says "underlined step"; 5 GA4 page shows the GA4 status table (Adobe map kept as a
separate comparison link). The same SVG-click bug affected the Adobe approach page and the implementation map page: fixed by the same change.
FIXED Dec 4 (6-8), the review's suggested wording, with one addition for 6: a custom event's parameters go on GA4 Event tags (`gaawe` in the
container) while page-level parameters ride on the Google tag (`googtag`), and the page now says both; 7 the launch step says to register
definitions before launch and allow 24-48 hours before checking reports, and names custom metrics; 8 a Tag Assistant consent check sits before
publishing, with a line that this site sets no consent defaults yet. Google's pages were checked through search results only, not opened from
the build environment: click the new Google links once.
