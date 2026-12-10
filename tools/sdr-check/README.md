# SDR compliance checker

Give it an SDR (solution design reference: the list of analytics variables a site is supposed to send) and a web address. It opens the site in a browser, records what the site pushes to its data layers and what it sends to Adobe and GA4, compares that with the SDR, and lists what needs fixing.

It is plain Node code. Nothing in it calls an AI service, and the same run gives the same results. (An assistant wrapper can convert an odd SDR layout into this format and explain the findings: the Claude Code plugin below, or `.claude/agents/sdr-auditor.md` inside this repository; see `AGENT.md`. It can also draft an SDR for a site that has none.)

**It sends nothing anywhere.** It only loads the pages you point it at and reads what the browser does. The site's own tags run as they would for any visitor, so use `--block-collection` if you do not want third-party analytics servers to receive the test visits. Only run it on sites you are allowed to test.

## Install it as a Claude Code plugin

This folder is also a Claude Code plugin, `sdr-checker`, listed in the repository's marketplace (`.claude-plugin/marketplace.json` at the root). Anyone can install it in Claude Code 2.1.275 or later:

```
/plugin install sdr-checker --marketplace NorthernMakr/markdanalytics
```

On an older version: `/plugin marketplace add NorthernMakr/markdanalytics`, then `/plugin install sdr-checker@markdanalytics`.

It adds two skills. `/sdr-checker:check` converts an SDR in any layout, writes check rules and journeys where they are missing, runs the checker and explains the report. `/sdr-checker:draft` scans a site with no SDR and writes a draft one. The skills are in `skills/`; the plugin manifest is `.claude-plugin/plugin.json`. The checker's two packages and Chromium are installed in the plugin's data folder on first use (after asking), and `SDR_CHECK_DEPS` points the checker at them (see `lib/deps.mjs`).

To try a change to the plugin locally: `claude plugin marketplace add <path to this repository>` then `claude plugin install sdr-checker@markdanalytics`, or `claude --plugin-dir tools/sdr-check`. `claude plugin validate tools/sdr-check` and `claude plugin validate .` check the manifests.

## Run it on this site

```
npx astro build
npx wrangler dev --port 8787 &          # wait until http://localhost:8787 answers
npm run check:sdr                       # report goes to tools/sdr-check/out/
npm run test:sdrcheck                   # unit tests, plus a run against a deliberately wrong SDR
```

`check:sdr` is this command:

```
node tools/sdr-check/cli.mjs --sdr src/data/sdr.json --url http://lab.test:8787 \
  --host-map lab.test=127.0.0.1 --journey tools/sdr-check/journeys/markdanalytics.json
```

The Web SDK needs a host name, not an IP address, so `--host-map lab.test=127.0.0.1` makes the browser resolve `lab.test` to your machine (the same trick `tests/check-adobe-context.cjs` uses).

Exit code: 1 if there is any FAIL or PRIVACY finding, 2 for a usage or setup error, otherwise 0.

## Run it on another site

```
node tools/sdr-check/cli.mjs --sdr their-sdr.xlsx --url https://www.example.com --pages 20 --journey their-journeys.json
```

Options:

| Option | Meaning |
|---|---|
| `--sdr <file>` | `.json` (this repo's format) or `.xlsx` |
| `--draft` | no SDR: write a draft SDR from what the site sends (see "Draft an SDR" below); use instead of `--sdr` |
| `--url <url>` | start page; the crawl stays on this origin |
| `--pages <n>` | how many pages to crawl (default 15). It visits a mix of site sections first, then fills up in link order |
| `--journey <file>` | journeys to run after the crawl (see below) |
| `--out <dir>` | where to write the reports (default `tools/sdr-check/out/`, ignored by git) |
| `--host-map "a=b,c=d"` | map host names to addresses, for local test sites |
| `--sheet <name>` | Excel sheet name (default `SDR`) |
| `--lang en\|fr` | language of the names when the SDR is this repo's JSON |
| `--wait <ms>` | pause after load and after scrolling (default 800). The tool also waits until no new push or hit has appeared for a moment |
| `--ignore a,b` | variable names to leave out of the "not in the SDR" check (`pageURL` is always left out) |
| `--block-collection` | answer third-party analytics requests with an empty reply instead of letting them through |

The checker needs two packages, Playwright and read-excel-file (only for `.xlsx` SDRs). It looks for them next to itself (`npm install` in this folder installs both, from `package.json`), then in the folder named by `SDR_CHECK_DEPS`, then in the global npm folder. Playwright also needs a browser: `npx playwright install chromium`.

## Draft an SDR

```
node tools/sdr-check/cli.mjs --draft --url https://www.example.com --pages 30 --journey their-journeys.json
```

With `--draft` and no `--sdr`, the crawl and journeys run as usual and `lib/draft.mjs` writes a draft SDR from what was recorded: `draft-sdr.xlsx` (sheets SDR, GA4 seen, Data layer events, About), `draft-sdr.json` (this repo's JSON shape, plus a `draft` object per row with what the scan saw) and `draft-sdr.md`. For each Adobe variable:

- **Set on**: "Every hit" when it was on at least 95% of Adobe hits, "Page views" when it was on at least 95% of page views and on no other hit, otherwise the data layer events it rode on. A check rule (`when`) is written only in those cases; for events, only when the variable was on at least 95% of the hits of those events.
- **Data layer source**: a field of the hit's own push or of the page-load push whose value equals the variable's on at least 90% of its hits. With fewer than three hits it is marked as a guess.
- **Value pattern**: values are cut at their most common separator (`:`, `|`, `>`, `/`, ` - `) and each part is classed as a number, a lower-case slug or free text. The most common shape becomes a regular expression, with the share of values that follow it and the values that don't. It goes into the check rule only when at least 80% follow it and the row has a rule. Free text with no separator gets no pattern.
- Values that look like personal data are masked and get no pattern.

The workbook's SDR sheet uses this site's own column layout, and Status is Live (the variable was seen being sent), so the draft loads straight back into the checker: `--sdr draft-sdr.xlsx`. On the same site, a confirmed draft passes except for values off the pattern, which then show as FAIL. `draft-xlsx.mjs <draft-sdr.json>` rebuilds the workbook after `draft-sdr.json` is edited (the plugin fills in suggested names this way). `lib/xlsx-write.mjs` writes the workbook with no outside packages.

Data layers: hits are matched with pushes to `window.adobeDataLayer` when the page has any, otherwise with pushes to `window.dataLayer` (tag manager entries such as `gtm.js` left out). A `window.digitalData` object is read at the end of each page and used for the page's values.

## SDR formats

**JSON** is `src/data/sdr.json`: a `variables` list where each row has `adobe` (variable name, or several separated by commas), `status` (`live` or `proposed`), `name`, `dl` (data layer source), `example`, `expiry`, `setOn`, and an optional `check` object.

**Excel** is the workbook the site publishes (`public/downloads/markdanalytics-sdr-en.xlsx`, sheet `SDR`). Columns are found by header name, case-insensitive, in any order, and extra columns are ignored. Recognised headers:

| Field | Header names accepted |
|---|---|
| Variable (required) | Variable, Variable ID, Variable name, Slot, Adobe, Adobe variable |
| Name | Name, Friendly name, Label, Description |
| Data layer source | Data layer source, Data layer, Source, Data layer key |
| Example | Example, Example value, Sample |
| Expiry | Expiry, Expires, Expiration |
| Set on | Set on, Send on, Sent on, Trigger, When |
| Status | Status, State (Live, Proposed, and similar words) |
| Check rule | Check rule, Check, QA rule |

A cell with several variables (`event11, event12, event13`) becomes one rule per variable. `s.eVar1`, `evar1` and `eVar1` all mean the same thing. A status that says "live", "production" or "implemented" counts as live; "proposed", "planned", "not live" or "draft" count as not live.

For any other layout (CSV, a pasted table, a different workbook) use the assistant wrapper or convert it by hand to the JSON shape.

## Check rules

A check rule says where a variable must appear and what its value must be. It is optional. In JSON it is a `check` object on the row; in Excel it is the last column, "Check rule", as compact text:

```
when=every-hit; source=page.name; pattern=^(wiki|shop|media)(:[a-z0-9-]+)+$; absentOn=interaction
```

Fields are separated by a semicolon and a space.

| Field | Meaning |
|---|---|
| `when` | `every-hit`, `page-view`, `interaction` (any hit that is not a page view), `event:<data layer event>[,<event>...]` (a hit caused by that data layer event; add `?path=value` to require a value in the push, as in `event:page scrolled?scroll.depth=25`), or `manual` (cannot be checked automatically). `every-hit`, `page-view` and `interaction` can be narrowed to pages whose page-load push has given values, as in `every-hit?page.section=media&page.type=article` (every hit on a news story) |
| `source` | A data layer path the value must equal, such as `page.name`. `a\|b` means "a, or else b". If the data layer has no value there, the variable is not required on that hit. For an event variable (`event5`) the source only says when it applies. |
| `pattern` | A regular expression the value must match |
| `absentOn` | A condition (same words as `when`) where the variable must NOT be sent |
| `events` | For a row that lists several event variables: `event11:page scrolled?scroll.depth=25\|event12:page scrolled?scroll.depth=50` |
| `optional` | `true`: a missing value is not a failure |

`source` is looked up in the data layer push that caused the hit, then in the page's first push that holds a `page` object (the page-load push). Hits are matched to pushes by event name, then by order.

If a row has no check rule, the tool infers `when` only from a "Set on" cell that says exactly "Every hit" or "Page views". Anything else is "observe only": the report says whether and where the variable was seen, and a live variable never seen is a WARN, because without a rule the tool cannot tell whether a page should have sent it.

## What it reports

- **FAIL**: a rule says the variable must be sent and it is missing; the value differs from its `source` or does not match its `pattern`; the variable is sent where `absentOn` forbids it; a live variable was never seen (and its rule is not tied to an event that never happened); an event happened in the data layer but no matching hit was seen for a variable that depends on it.
- **PRIVACY**: any value in a data layer push, a hit, or a page address that looks like an email address, a phone number, or a run of nine or more digits. The report shows where, and masks the value.
- **WARN**: a variable is sent but is not in the SDR; a variable the SDR marks Proposed is being sent; a context variable changes value within one page view; a variable could not be checked because no journey exercised its event; a data layer event never produced a hit (often a click or form that leaves the page before the hit goes out); a journey stopped early.
- **PASS** and **observe only** rows, with the pages seen and up to three example values (masked if they look personal).

Outputs in `--out`: `report.json`, `report.md`, and `report.html` (one self-contained file, no external assets).

## Journeys

A journey file lists named journeys. Each one runs in a fresh browser session (no cookies). Paths are relative to the `--url` origin.

```json
{
  "journeys": [
    {
      "name": "Add to cart",
      "description": "Optional note",
      "steps": [
        { "goto": "/shop/product/tidepool-daypack/" },
        { "select": "#qty", "value": "2" },
        { "click": ".add-form button[type=submit]" },
        { "fill": "form.search-box input[name=q]", "value": "tent" },
        { "press": "form.search-box input[name=q]", "key": "Enter" },
        { "check": "input[name=tier][value=express]" },
        { "waitForUrl": "confirmation" },
        { "playVideo": "video", "finish": true },
        { "scrollToBottom": true },
        { "wait": 800 }
      ]
    }
  ]
}
```

Steps: `stub` (an address pattern, with optional `json` answer and `status`: the browser answers requests to it itself, so a form can be sent without the site's server receiving anything), `goto`, `click`, `fill` (+`value`), `select` (+`value`), `check`, `press` (+`key`), `waitForUrl` (a regular expression), `playVideo` (a selector; `finish: true` jumps near the end so milestones and completion fire), `scrollToBottom`, `wait` (milliseconds). Selectors are CSS selectors. After each step the tool waits until the page goes quiet. If a step fails, the journey stops and the report says where. Journeys must not submit real orders or forms on a live site; they run exactly what you write.

`journeys/markdanalytics.json` has the journeys for this site: store purchase, remove from cart, news story with video, search on each of the three sites, a search with no results, a language switch, a product page link click, wiki link clicks, a story read to the end with its video played at full length (about 35 seconds), the same story in French, a landing with a campaign code, a store promotion click, and the contact form sent with the form's request answered by the checker (a `stub` step), so no mail is sent.

## What it can see

It reads hits in these shapes. The parsers are pure functions with unit tests (`test/parsers.test.mjs`), because GA4 and real Adobe servers cannot be reached from the build sandbox.

- Adobe Web SDK / Edge Network: requests whose path contains `/ee/` and `/interact` or `/collect`; JSON body `events[].xdm` and `events[].data.__adobe.analytics`. Standard XDM fields are mapped: `web.webPageDetails.name` to `pageName`, `siteSection` to `channel`, `commerce.*` to events (`prodView`, `scAdd` and so on), `productListItems` to `products`, and `_experience.analytics.customDimensions.eVars / props` and `event1to100`.
- Adobe AppMeasurement: paths containing `/b/ss/` (query or POST body): `pageName`, `v1...` as eVars, `c1...` as props, `events`, `pe` and `pev2` for link calls, `g` for the URL.
- GA4: `/g/collect` (query plus batched POST body lines): `en`, `ep.*`, `epn.*`, `up.*`, `dl`, `dt`.
- Data layers: every push to `window.dataLayer` and `window.adobeDataLayer` (hooked before the page's scripts run), plus anything already in the arrays at the end of each page.

Only this site's own mock Edge (`/ee/` on the same domain) was exercised end to end. The AppMeasurement and GA4 parsers are tested with fixture strings only.

## Limits

- It sees what the browser sends, not how Adobe or Google process it (report suite settings, processing rules, attribution, filters).
- SDR rows are checked against Adobe hits only. GA4 hits are parsed and scanned for personal data, but not yet compared with GA4 columns of an SDR.
- A site behind a consent banner shows nothing until a journey step accepts it (use `click` on the accept button first).
- Single-page apps, logins and checkouts need a journey; the crawler only follows plain links.
- Bot protection or a firewall may block it.
- A hit for a click that leaves the page can be cancelled by the browser. The report shows these as "pushed but no hit seen".
- Matching a hit to its data layer push is by event name and order. If a site's tags do not line up with its pushes, source checks are skipped for those hits (the report counts them).
- `source` paths and event names are the site's own. Writing rules for another site means reading its data layer first.

## Files

```
cli.mjs            command line
index.js           lets `node --test tools/sdr-check/` run the unit tests
lib/parsers.mjs    request -> hits (Adobe Edge, AppMeasurement, GA4)
lib/rules.mjs      check rule text, names, status
lib/sdr-load.mjs   JSON and Excel loading
lib/pair.mjs       match hits to data layer pushes
lib/evaluate.mjs   rules against observations -> rows and findings
lib/privacy.mjs    personal data patterns and masking
lib/crawl.mjs      browser: crawl, journeys, recording
lib/report.mjs     report.json, report.md, report.html
journeys/          journey files
test/              unit tests and the browser test
AGENT.md           portable prompt for an assistant
.claude-plugin/    plugin manifest (Claude Code)
skills/            the plugin's two skills: check and draft
package.json       the two packages the checker needs
draft-xlsx.mjs     rebuild a draft workbook from an edited draft-sdr.json
lib/deps.mjs       find Playwright and read-excel-file
lib/draft.mjs      observations -> draft SDR
lib/draft-report.mjs  draft SDR -> Excel and Markdown
lib/xlsx-write.mjs Excel writer with no outside packages
```
