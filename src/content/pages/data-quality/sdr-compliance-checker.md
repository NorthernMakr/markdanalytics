---
title: SDR Compliance Checker
description: A tool that checks a website against its solution design reference (SDR) and lists what needs fixing. First version, proven on this site's demo store and news site.
pubDate: 2026-11-29
category: Data quality monitoring
tags: [QA, SDR, data quality, automation, Adobe Analytics, GA4]
platform: Both
---

**An SDR says what a site should send. This tool checks what it actually sends.** You give it an SDR and a web address. It opens the site in a browser, records what the site pushes to its data layers and what it sends to Adobe and GA4, and lists the items that need fixing. It's part of stream 4, the maintenance plan, on the [implementation map](/process/implementation-map/).

<div class="panel warn">
<p><strong>Tested on this site only.</strong> The checker has not been tested against any site other than my own. If you try it on yours, <a href="/contact/">tell me how it went</a>.</p>
</div>

## The problem it solves

An [SDR](/implementation/sdr/) is a promise. Months later nobody knows whether the site still keeps it. A page template changes, a tag is renamed, a variable quietly stops arriving, or a new one starts that nobody documented. Checking by hand means opening hundreds of hits in a browser's developer tools, so it gets done rarely, and the date of the last check is what tells you whether to trust a number.

## How it works

1. **Load the SDR.** Either this site's JSON file or an Excel workbook. Columns are found by their headers, so another organization's SDR with similar headers loads too. Each variable can carry an optional check rule, such as "on every hit, equal to `page.name`, matching this pattern".
2. **Visit the site.** A browser opens the start page, follows same-site links up to a page limit, and scrolls each page to the bottom. A journey file adds the things a crawler can't do: add to cart and check out, play a video, run a search, switch language.
3. **Record.** Every push to `window.dataLayer` and `window.adobeDataLayer`, and every Adobe Web SDK, Adobe AppMeasurement and GA4 request, is recorded and turned into one common shape.
4. **Compare.** Each hit is matched to the data layer push that caused it, then checked against the rules.
5. **Report.** A summary, the items that need fixing in priority order, a table of every variable, the pages and journeys covered, and the limits. It comes as JSON, Markdown and one self-contained HTML file.

## What it checks

| Result | What it means |
|---|---|
| **FAIL** | A variable that must be sent is missing. A value differs from its data layer source or doesn't match its pattern. A variable is sent where it must not be. A variable documented as live was never seen. |
| **PRIVACY** | A value in a data layer push, a hit or a page address looks like an email address, a phone number or a long run of digits. The report shows where, and masks the value. |
| **WARN** | A variable is sent but isn't in the SDR. A variable marked Proposed is being sent. A context variable changes within one page view. A variable could not be checked because no journey exercised its event. A data layer event never produced a hit. |
| **PASS** | The variable was present and correct everywhere its rule applies. The report lists the pages and up to three example values. |
| **Observed only** | The SDR gives no rule for the variable, so the report only says whether and where it was seen. |

Anything with a FAIL or PRIVACY result makes the command exit with code 1, so it can stop a release.

## A real run on this site

This is the second of two runs I made on the same build, on a local copy of this site (29 November 2026, SDR 1.7): 15 pages crawled plus 15 journeys (store purchase, remove from cart, news story with video, a search on each of the three sites, a search with no results, a language switch, a product page link click, a run of wiki link clicks: a menu link, a link in the text, a file download and a link to another site, a news story scrolled to the end with its video played at full length, the same story in French, a landing from an email link with a campaign code, a click on a store promotion, and the contact form sent, where the checker answers the form's request itself so the site's server receives nothing and no mail is sent), 237 Adobe hits seen. 209 requests to GA4 were also seen leaving the browser; they are scanned for personal data but not compared with the SDR (see the limits below), and I did not check whether Google received them.

| Result | Count |
|---|---|
| FAIL | 0 |
| PRIVACY | 0 |
| WARN | 1 |
| PASS (variables) | 87 |
| Proposed and not sent, as documented | 5 |

Items that need fixing:

- **WARN: `channel` is sent but is not in the SDR.** The bridge script sends the site section in the standard XDM page field. The SDR documents it as `eVar3` and `prop3` but doesn't list the standard field. A gap in the SDR, to document or remove.

**Runs vary.** The first run on the same build gave FAIL 2, PRIVACY 0, WARN 1, PASS 85: two page scroll hits on the store home page (`event12` and `event13`) were not seen, though their data layer events were pushed. Earlier runs of the checker on earlier builds listed `language switched` or `link clicked` as pushed without a hit, a click that sent the visitor to another page at once. The checker's first run found that such hits were being lost, and the site has since been changed: every event except the page view is now sent with `documentUnloading: true`, so the Web SDK uses `sendBeacon`, and the stand-in Edge now sets an identity cookie the SDK can read. That change is not proven to have fixed the problem. A separate test, `npm run test:navhits`, measures arrival at a local Edge instead: with a normal 100 ms page load all clicks it tried arrived; with no delay at all some still did not. Worth confirming in a real browser.

The checker narrows a rule to a page type when a variable is only sent on some pages (for example `every-hit?page.section=media&page.type=article` for the news story variables). The campaign rule is only really tested when a journey lands on a page that carries the parameter (without one it passes without being exercised), so a campaign journey is part of the run.

[Open the full sample report](/downloads/sdr-check-sample-report.html). It holds only this site's own demo data.

## Run it on your own site

The checker comes as a plugin for [Claude Code](https://code.claude.com/docs/en/overview), so you can run it on your own computer against your own site. It does two things:

- **Check a site against its SDR.** Give it your SDR in whatever layout you keep it (Excel, CSV, a pasted table) and a web address. The assistant converts the SDR, writes check rules and journeys where they're missing and marks them as inferred, runs the checker and explains the findings.
- **Draft an SDR when there isn't one.** Give it a web address. It scans the site and writes an Excel SDR in the same layout as [mine](/implementation/sdr/), for you to confirm. See [Draft an SDR from a scan](#draft-an-sdr-from-a-scan) below.

The checking itself is plain code with no AI in it, so the same run gives the same results. The assistant only converts, plans and explains.

To install it, run this in Claude Code (version 2.1.275 or later):

```
/plugin install sdr-checker --marketplace NorthernMakr/markdanalytics
```

On an older version, add the marketplace first, then install:

```
/plugin marketplace add NorthernMakr/markdanalytics
/plugin install sdr-checker@markdanalytics
```

Then ask for `/sdr-checker:check` or `/sdr-checker:draft`, or just describe what you want. The first run asks before it downloads what the checker needs: Node 20 or later must already be installed, and it adds two packages and a copy of the Chromium browser (about 150 MB).

Only run it on a site you're allowed to test. It sends nothing anywhere itself; the site's own tags run as they would for any visitor, and `--block-collection` stops the test visits from reaching your analytics servers.

### Without Claude

The checker also runs on its own from a copy of [this site's repository](https://github.com/NorthernMakr/markdanalytics), with no AI. You need Node 20 or later. In `tools/sdr-check/`, run `npm install` and `npx playwright install chromium` once, then:

```
node cli.mjs --sdr your-sdr.xlsx --url https://www.example.com --journey your-journeys.json
node cli.mjs --draft --url https://www.example.com --pages 30
```

Without the assistant, the SDR has to be JSON in the checker's format or an Excel sheet with ordinary headers (Variable, Name, Data layer source, Set on, Status, Check rule). The README in `tools/sdr-check/` explains the formats, the check rule syntax and how to write a journey file. On this site's own demo, `npm run check:sdr` runs the whole check with the demo running locally on port 8787.

## Draft an SDR from a scan

Some sites have lost their SDR, or stopped maintaining it. The checker already records everything a site sends, so the draft mode runs with no SDR at all and writes one from what it finds.

- **What it writes.** An Excel workbook with a row for each Adobe variable seen: when it's sent (every hit, page views only, or certain events), the data layer field that held the same value, example values, how many hits and pages it appeared on, and a check rule where the scan was sure. Other sheets list the GA4 events and parameters seen, and the data layer events that never produced an Adobe hit.
- **The most common pattern becomes the convention.** For page names, link names and similar values, the scan finds the shape most values follow (for example lower case, colon separated, two to four parts), records it with the share that follows it, and lists the values that don't.
- **It goes straight back into the checker.** Once you've confirmed the draft, check the site against it. Values off the pattern then show up as failures, which is the point.
- **What a scan can't recover.** Why a variable exists; the settings kept inside Adobe or Google, such as expiry, allocation and classifications; anything on pages the scan didn't reach. And common isn't the same as correct: the convention in practice may not be what was intended.

The result is a draft for a person to confirm, not a finished SDR.

## Status and limits

This is a first version. It's proven on this site's demo store and news site. It is built to read standard Adobe and GA4 hits, but it's not yet proven on other sites.

- It sees what the browser sends, not how Adobe or Google process it afterwards.
- Only this site's stand-in Edge Network could be exercised end to end here. The Adobe AppMeasurement and GA4 readers are tested with sample requests only, and SDR rows are not yet compared with GA4 parameters.
- It checks only the pages it visited and the journeys it ran. A variable nothing exercised is reported as not checked, not as a pass.
- A site behind a consent banner shows nothing until a journey step accepts it. Single-page apps and logins need journeys. Bot protection may block it.
- The draft mode is new. It's tested with recorded sample data, not yet on a live site.
- With the plugin, the assistant reads an SDR in any layout and explains findings. The checker itself is plain code, so its results are repeatable.

## What's next

A hosted version where a visitor uploads an SDR and a web address and gets the report back. Scheduled runs with alerts when something that passed starts to fail. Checks of GA4 parameters against the SDR's GA4 columns.
