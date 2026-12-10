---
description: Draft an SDR (solution design reference) for a website that has none, or has lost track of it, from what the site actually sends. Use when someone wants to document a site's Adobe Analytics variables, or check a site but has no SDR. Scans the site in a real browser and writes an Excel SDR for a person to confirm.
argument-hint: "[web address]"
---

# Draft an SDR from a scan

The scan is done by plain code that comes with this plugin (`${CLAUDE_PLUGIN_ROOT}/cli.mjs --draft`). It opens the site in a browser, records every data layer push and every Adobe and GA4 request, and writes a draft SDR: one row per Adobe variable it saw, with when it was sent, which data layer field held the same value, example values, and the value pattern most values follow (with the values that don't). Your job is to run it, fill in what a scan can suggest, and tell the user clearly what still needs a person.

## 1. Confirm permission

Only scan a site the user says they are allowed to test. If they have not said so, ask once and wait.

## 2. Set up (once per computer)

Same as the `check` skill: Node 20 or later, two packages, and Chromium (about 150 MB). Tell the user what will be downloaded and ask before installing.

```bash
node --version
npm install --prefix "${CLAUDE_PLUGIN_DATA}" playwright@1.63.0 read-excel-file@9.3.20
cd "${CLAUDE_PLUGIN_DATA}" && npx playwright install chromium
```

## 3. Plan the scan

A draft only covers what the scan saw. Ask the user, in one message, which parts of the site matter (for example the store, the checkout, search, articles, video, sign-up) and whether there is a consent banner. Then:

- set `--pages` high enough to reach each part (default 15; 30 to 60 for a larger site),
- write a journey file for anything behind a click, a form, a search, a video or a cart (format: `${CLAUDE_PLUGIN_ROOT}/README.md`, section "Journeys"). A site with a consent banner needs a journey whose first step clicks its accept button; the crawl alone will see no hits there.

Never write a journey that places a real order, sends a real form or message, or signs in with a real account, unless the user gives you a test account for that purpose.

## 4. Run the scan

```bash
SDR_CHECK_DEPS="${CLAUDE_PLUGIN_DATA}" node "${CLAUDE_PLUGIN_ROOT}/cli.mjs" --draft --url <start URL> --pages 30 [--journey <file>] --out ./sdr-draft
```

Add `--block-collection` if the user does not want the test visits to reach their analytics servers. It writes `draft-sdr.xlsx` (sheets: SDR, GA4 seen, Data layer events, About), `draft-sdr.json` and `draft-sdr.md`.

## 5. Suggest names, then rebuild the workbook

Read `./sdr-draft/draft-sdr.json`. For each row, suggest a short plain-language name in `name.en` from the variable's data layer source and example values (for example `page.name` becomes "Page name", `search.term` becomes "Search term"). Where the source and values do not make the meaning clear, leave the name empty rather than guess. Do not fill expiry or allocation: those are Adobe settings a scan cannot see. Then rebuild the workbook:

```bash
node "${CLAUDE_PLUGIN_ROOT}/draft-xlsx.mjs" ./sdr-draft/draft-sdr.json
```

## 6. Report

Give the user a short summary:

- how many variables were found and how many got a check rule,
- the main conventions (for example "page names are lower case, colon separated, 2 to 4 parts, followed by 94% of values") and the values that break them, with their pages,
- data layer events that produced no Adobe hit (from the "Data layer events" sheet): some may be meant for another tool, some may be missing tags,
- anything that looks like personal data (values are masked in the files; never repeat a full value),
- what the scan could not cover: pages and actions it did not reach, and everything set inside Adobe (expiry, allocation, classifications, processing rules) or in the business (why each variable exists).

Say plainly that every row is a draft for a person to confirm, and that the most common pattern is not always the intended one. Once the user has confirmed the draft, offer to check the site against it with the `check` skill (`--sdr ./sdr-draft/draft-sdr.xlsx`); values off the pattern will then show as FAIL, which is the point.

## Rules you never break

- Never invent a variable, a value or a page the scan did not record.
- Mark the names you suggested as suggestions.
- Mask anything that looks like personal data.
- Do not edit the site or its analytics code.
