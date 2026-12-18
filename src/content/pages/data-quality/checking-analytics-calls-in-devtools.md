---
title: "Checking Analytics Calls in Browser DevTools"
description: "How to see what a page sends to Google Analytics 4 and to Adobe: the Network panel filters to type, the few parameters worth reading first, and the console commands that switch on Adobe Tags and Web SDK debugging."
pubDate: 2026-12-04
updatedDate: 2026-12-10
category: Data quality monitoring
tags: [QA, DevTools, GA4, Adobe Analytics, Web SDK, testing]
platform: Both
order: 3
---

**Before any tool, look at the request.** The browser's Network panel shows exactly what left the page, whatever the tag manager thinks it sent. It proves what the browser sent, not what Google or Adobe did with it afterwards.

## Set up the panel

1. Open DevTools (F12, or Cmd+Option+I on a Mac) and choose **Network** ([Chrome: Network features reference](https://developer.chrome.com/docs/devtools/network/reference)).
2. Tick **Preserve log** (called "Keep log" in some versions). Without it, the list empties on every page load, and a click that leaves the page loses the very hit you wanted to see.
3. Leave **Disable cache** off, unless you're also testing what a first visit loads.
4. Reload the page, so the page view is in the list, then type in the **Filter** box.

## Filters to type

| You want | Type in Filter | What you'll see |
|---|---|---|
| GA4 hits | `collect?v=2` (or `g/collect`) | One row per GA4 request, named `collect?v=2&tid=G-…`. A request can carry several events, so open Payload to see them |
| Adobe Web SDK hits, on this site | `/ee/` | `interact` and `collect` rows. The mock Edge on this domain answers them |
| Adobe Web SDK hits, anywhere | `configId` | Every Web SDK request carries the datastream ID in its address |
| Both at once | `collect` | Also catches the Adobe `collect` rows, so tell them apart by the address |

On a real site the Adobe address is the site's own edge domain, or `edge.adobedc.net`, not `/ee/` on the page's domain. `configId` works on both. If the site sends GA4 through a server-side tag manager, the address is the site's own subdomain, so search for `v=2` and `tid=`.

## GA4: what to read

Click a `collect?v=2…` row, open **Payload**, and look under **Query string parameters**. Google doesn't publish the format of these browser requests, so what follows is what they look like on this site, not a Google specification.

| Parameter | Means | Check |
|---|---|---|
| `tid` | Measurement ID | It's the property you expect, not a test property |
| `en` | Event name | `page_view`, `link_click`, `search`, `purchase`, spelled as the [SDR](/implementation/sdr/) says |
| `dl` | Page address | The real address, in the page's language |
| `dt` | Page title | The English page name, the same in both languages (see the note below) |
| `ep.<name>` | Text parameter | `ep.page_type`, `ep.link_name`: the values the SDR lists, in English on both language versions |
| `epn.<name>` | Number parameter | `epn.value`, `epn.percent_scrolled` |

**The shared parameters.** The Google tag in this site's container is set to add `page_title`, `page_name`, `page_type`, `site_section`, `site_subsection`, `page_language` and others to every event. A hit that carries only `dl` and `dt` has none of them. That means the published container is older than the one in the repository, or the tag fired before the page data was in the data layer. Check the container version in Tag Manager before you suspect the page.

**The page title.** GA4 reads the title of a page view from the browser tab, so a French page would show a French title. This site's Google tag sets `page_title` to the English page name, and it travels in `dt`, so `dt` should read like `wiki:process:google-analytics-approach` on both language versions. If `dt` shows the tab title, the container is older than the one in the repository. The Pages and screens report then has one row per page, not one per language.

For events with an `items` list (the store), the products appear as numbered parameters (e.g. `pr1`, `pr2`, etc.). Tag Manager's own preview mode and GA4's DebugView show them in a readable list, so use those when the Network view gets hard to read ([Google: preview and debug containers](https://support.google.com/tagmanager/answer/6107056), [Google: DebugView](https://support.google.com/analytics/answer/7201382)).

## Adobe: what to read

Click an `interact` or `collect` row and open **Payload**. This one is a JSON body, and the useful part is under `events[0]`.

| Where | Means | Check |
|---|---|---|
| `events[0].xdm.eventType` | What kind of hit | `web.webpagedetails.pageViews` for a page view; a link, file or commerce event type for the rest |
| `events[0].xdm.web.webPageDetails` | Page name, address, section | Name and section match the data layer |
| `events[0].xdm.web.webInteraction` | Link name and type | Present on every hit that is not a page view. A hit with a page name and no interaction type counts as a page view ([Adobe: hit types](https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/hit-types)) |
| `events[0].data.__adobe.analytics` | [eVars](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/evar), [props](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/prop) and events | Each variable has the number the SDR gives it. One events list holds every event of the hit ([Adobe: variable mapping](https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/data-var-mapping)) |

Adobe's own extension, [Experience Platform Debugger](https://experienceleague.adobe.com/en/docs/experience-platform/debugger/home), lists the same calls in a friendlier layout. The setup of this site's stand-in Edge is described in [Testing the Adobe Web SDK without an Adobe account](/data-quality/testing-adobe-web-sdk-without-an-adobe-account/).

### Request versus reply

Every Web SDK request goes to the Edge Network, and the Edge answers it. Which endpoint the SDK calls decides what you see in that answer:

- **`interact`:** the SDK waits for the reply, because it can carry something back to the page (e.g. identity, personalization, etc.). On this site, the reply also holds a `lab:received` handle that echoes what the stand-in Edge received, so you can compare what the page sent with what arrived.
- **`collect`:** the SDK sends the event and doesn't wait. It uses this endpoint for an event marked "document will unload" once the visitor's identity is set, and sends it with the browser's `sendBeacon`, which hands the request over even if the page closes. On this site, that's every event except the page view, and the stand-in Edge answers with an empty 204.

In production the reply comes from Adobe, not from this site, and it can look different: Adobe's collect endpoint returns a 204 with no content when the request asks for a silent reply, and otherwise a small body with a request ID ([Adobe: collect endpoint](https://developer.adobe.com/data-collection-apis/docs/endpoints/collect/)). Either way, a successful reply only means the Edge Network accepted the request. It doesn't prove the data reached a report suite: the datastream, the report suite mapping and Adobe's processing all come after it, so confirm the numbers in Analytics reports, not in the browser.

## Use the console

The Network panel shows what left the page. The **Console** panel shows why: which rule fired, what the SDK was asked to do, and what the data layer held at the time. Turn on the tools' own logging first, so they tell you more than errors.

### Adobe Tags (Launch): `_satellite.setDebug(true)`

On a site that runs an Adobe Tags library, type this in the console and reload:

```js
_satellite.setDebug(true);
```

The console then logs each rule as it fires, with its events, conditions and actions, plus messages from extensions. It's the quickest way to answer "did my rule run, and which one?" Three things to know ([Adobe: enable debug logging](https://experienceleague.adobe.com/en/docs/experience-platform/collection/debugging/logging)):

- **It stays on.** Adobe stores tag debug mode in the browser's local storage for that site, so it survives reloads and restarts. Turn it off with `_satellite.setDebug(false)` when you're done.
- **It only affects your browser.** Visitors see nothing.
- **It can be overridden for the Web SDK.** Adobe notes that a Web SDK override (below) can turn off the SDK's messages while tag debug mode is still on. To get them back, run `_satellite.setDebug(false)` and then `_satellite.setDebug(true)`.

A few more commands from the same `_satellite` object help while you're there ([Adobe: satellite object](https://experienceleague.adobe.com/en/docs/experience-platform/tags/client-side/satellite-object)):

| Type | Tells you |
|---|---|
| `_satellite.buildInfo` | When the library was built. If it's older than your last publish, you're testing a cached or wrong library |
| `_satellite.environment` | Which environment's library loaded: development, staging or production |
| `_satellite.getVar('page name')` | The current value of a data element, by its name |

### Adobe Web SDK: `alloy("setDebug")` or `?alloy_debug=true`

The Web SDK has its own logging, which works with or without Tags:

```js
alloy("setDebug", { enabled: true });
```

Or add `alloy_debug=true` to the page address (`?alloy_debug=true`, or `&alloy_debug=true` if the address already has a query string). The console then logs what the SDK does with each command, including the requests it sends. The setting lasts for the tab's session on that site, so removing the parameter from the address doesn't turn it off; use `alloy("setDebug", { enabled: false })` or load the page with `alloy_debug=false` (same Adobe page).

### The data layers

- **Adobe:** `adobeDataLayer` lists every push in order. Where the Adobe Client Data Layer library is loaded, `adobeDataLayer.getState()` returns the merged state, and `adobeDataLayer.getState('page.name')` returns one value ([Adobe Client Data Layer](https://github.com/adobe/adobe-client-data-layer/wiki)).
- **Google:** `dataLayer` lists every push in order. Tag Manager's preview mode shows the values each tag read, which is easier than reading the array ([Google: preview and debug containers](https://support.google.com/tagmanager/answer/6107056)).

### On this site

This site has no Tags library (a bridge script stands in for it), so `_satellite` is undefined here. The Web SDK commands work, though: open any page with `?alloy_debug=true` and the console logs every request the SDK builds. `window.labEdgeLog` holds the same payloads the Event log shows, and `adobeDataLayer` is a plain array, so `getState()` isn't available.

## A short routine

1. Filter, reload, and count: one page view per page, not two.
2. Click through one link, one search and one scroll. Each Network row is a request, and a GA4 request can contain several events. Open Payload and count the event names you expected for each action.
3. For each row, read the name (`en` or `eventType`), then two or three parameters from the SDR row for that event.
4. Switch the page to French. The page name, product ID and link name should be identical to the English ones, and `page_language` should change from `en-CA` to `fr-CA`. The address changes, and a search term stays in the language the visitor typed.
5. Look for anything that identifies a person. An address, a name or text typed in a form should never appear.

For the same checks across every page, on a schedule, use the [SDR compliance checker](/data-quality/sdr-compliance-checker/): it does what this routine does by hand.
