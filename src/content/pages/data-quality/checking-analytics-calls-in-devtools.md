---
title: "Checking Analytics Calls in Browser DevTools"
description: "How to see what a page sends to Google Analytics 4 and to Adobe, using the Network panel: the filters to type, and the few parameters worth reading first."
pubDate: 2026-12-04
updatedDate: 2026-12-04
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

For events with an `items` list (the store), the products appear as numbered parameters such as `pr1`. Tag Manager's own preview mode and GA4's DebugView show them in a readable list, so use those when the Network view gets hard to read ([Google: preview and debug containers](https://support.google.com/tagmanager/answer/6107056), [Google: DebugView](https://support.google.com/analytics/answer/7201382)).

## Adobe: what to read

Click an `interact` or `collect` row and open **Payload**. This one is a JSON body, and the useful part is under `events[0]`.

| Where | Means | Check |
|---|---|---|
| `events[0].xdm.eventType` | What kind of hit | `web.webpagedetails.pageViews` for a page view; a link, file or commerce event type for the rest |
| `events[0].xdm.web.webPageDetails` | Page name, address, section | Name and section match the data layer |
| `events[0].xdm.web.webInteraction` | Link name and type | Present on every hit that is not a page view. A hit with a page name and no interaction type counts as a page view ([Adobe: hit types](https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/hit-types)) |
| `events[0].data.__adobe.analytics` | eVars, props and events | Each variable has the number the SDR gives it. One events list holds every event of the hit ([Adobe: variable mapping](https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/data-var-mapping)) |

**Request versus reply.** On this site, an `interact` reply carries a `lab:received` handle that echoes what arrived. A `collect` request has an empty 204 reply. In production the reply is Adobe's, and an accepted request doesn't mean the data reached a report suite.

Adobe's own extension, [Experience Platform Debugger](https://experienceleague.adobe.com/en/docs/experience-platform/debugger/home), lists the same calls in a friendlier layout. The setup of this site's stand-in Edge is described in [Testing the Adobe Web SDK without an Adobe account](/data-quality/testing-adobe-web-sdk-without-an-adobe-account/).

## A short routine

1. Filter, reload, and count: one page view per page, not two.
2. Click through one link, one search and one scroll. Each Network row is a request, and a GA4 request can contain several events. Open Payload and count the event names you expected for each action.
3. For each row, read the name (`en` or `eventType`), then two or three parameters from the SDR row for that event.
4. Switch the page to French. The page name, product ID and link name should be identical to the English ones, and `page_language` should change from `en-CA` to `fr-CA`. The address changes, and a search term stays in the language the visitor typed.
5. Look for anything that identifies a person. An address, a name or text typed in a form should never appear.

For the same checks across every page, on a schedule, use the [SDR compliance checker](/data-quality/sdr-compliance-checker/): it does what this routine does by hand.
