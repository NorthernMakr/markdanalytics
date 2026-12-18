---
title: Testing the Adobe Web SDK Without an Adobe Account
description: How this site runs Adobe's real Web SDK against a stand-in Edge Network, so every XDM request can be built, sent and inspected without any data reaching Adobe.
pubDate: 2026-10-29
updatedDate: 2026-11-29
category: Web SDK
tags: [Web SDK, alloy.js, XDM, Edge Network, Adobe Analytics]
platform: Adobe
---

Practising a Web SDK implementation normally needs an Adobe org and a datastream before you can send a single event, plus a schema if the data is going to Experience Platform or CJA. For Adobe Analytics alone, no custom schema is needed ([Adobe: set up Analytics with the Web SDK](https://experienceleague.adobe.com/en/docs/platform-learn/implement-web-sdk/applications-setup/setup-analytics)).

This site skips all of that. It runs Adobe's real Web SDK library, but points it at a small stand-in for Adobe's Edge Network that lives on this domain. The SDK behaves exactly as it would in production: it builds XDM payloads, manages identity, sets its cookies and makes real network requests. Those requests just never leave markdanalytics.ca.

This is a workaround for not having access to an Adobe account, not a recommended architecture. The [implementation map](/process/implementation-map/#the-adobe-side-of-this-site-is-a-workaround) shows which parts of a real Adobe implementation it stands in for.

## The moving parts

| Piece | Where it lives | What it does |
|---|---|---|
| Web SDK (`alloy.js` 2.36.1) | `/vendor/alloy-2.36.1.min.js` | Adobe's own library, self-hosted, unmodified |
| Bridge script | `/lab/websdk-bridge.js` | Turns `adobeDataLayer` events into `sendEvent` calls with XDM, the job an Adobe Tags rule would normally do |
| Mock Edge Network | `markdanalytics.ca/ee/*` (a Cloudflare Worker) | Answers the SDK's requests the way Adobe's edge would |
| Event log, Web SDK tab | Bottom-right of every page | Shows each request the SDK built and where it went |

## How a request flows

1. A page pushes an event to the Adobe Client Data Layer, e.g. `adobeDataLayer.push({ event: "cart add", productListItems: [...] })`.
2. The bridge maps it to XDM and calls `alloy("sendEvent", { xdm, data })`.
3. The SDK enriches the payload with its automatic fields (`device`, `environment`, `placeContext`, `timestamp`, `implementationDetails`) and runs `onBeforeEventSend`, which copies the finished payload into the Event log.
4. The SDK POSTs to `https://markdanalytics.ca/ee/v1/interact`, because `edgeDomain` is set to this site instead of Adobe's default `edge.adobedc.net`.
5. The Worker replies with a minimal Edge response: an ECID in an `identity:result` handle, and a `state:store` handle so the SDK writes its `kndctr_…_identity` cookie, just as it would with Adobe. It also echoes back what it received.

From the SDK's point of view, it is talking to the Edge Network.

## The configuration

```js
alloy("configure", {
  datastreamId: "lab-mock-datastream-0000",   // placeholder, never checked
  orgId: "MARKDLAB000000000000000@AdobeOrg",  // placeholder
  edgeDomain: location.hostname,              // send to this site, not Adobe
  defaultConsent: "in",
  clickCollectionEnabled: false,              // only the events this site sends
  onBeforeEventSend: (content) => {
    // copy content.xdm and content.data into the Event log
  },
});
```

The IDs are placeholders because nothing validates them. The mock Edge accepts any datastream.

## XDM mapping

Commerce events use the standard XDM `commerce` fields, and three Adobe rules decide how each hit is built:

- **One list of events.** When the data object carries `events`, Adobe drops the events it would have taken from XDM ([Adobe: events](https://experienceleague.adobe.com/en/docs/analytics/implementation/vars/page-vars/events/events-overview)). So a named Add to cart sends `scAdd,event5` together in that one list. The XDM commerce field is still sent, for a Platform dataset.
- **A commerce action is a link event.** A hit with a page name and no interaction type counts as a page view ([Adobe: hit types](https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/hit-types)). Product views, cart adds and purchases are sent after the page view, so each carries an interaction type and adds no page view.
- **Products never travel without an event.** Products sent with no event count a Product View ([Adobe: products](https://experienceleague.adobe.com/en/docs/analytics/implementation/vars/page-vars/products)). A list shown, a checkout step and a wishlist add have no Adobe event, so the products variable is blanked for Analytics on those hits.

An outside review found that an earlier version broke all three rules. The browser tests had passed, because they check what is sent, not how Adobe counts it. `npm run test:adoberules` now applies these rules to every store hit.

| adobeDataLayer event | XDM `eventType` | Analytics equivalent |
|---|---|---|
| `page loaded` | `web.webpagedetails.pageViews` | page view |
| `product viewed` | `commerce.productViews` | `prodView` |
| `cart add` | `commerce.productListAdds` | `scAdd` |
| `cart remove` | `commerce.productListRemovals` | `scRemove` |
| `cart viewed` | `commerce.productListViews` | `scView` |
| `checkout started` | `commerce.checkouts` | `scCheckout` |
| `purchase` | `commerce.purchases` + `commerce.order` | `purchase` with `purchaseID` |
| `wishlist add` | `commerce.saveForLaters` | no Analytics success event (the products variable is blanked, see the rules above) |
| everything else | `web.webinteraction.linkClicks` | link call named after the event |

Products travel in `productListItems` (`SKU`, `name`, `quantity`, `priceTotal`, `productCategories`). Every request also sets Analytics variables directly through `data.__adobe.analytics`, to show that path.

The [eVars](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/evar) describe the context and go on **every** request, page views and interactions alike: [`eVar1`](/implementation/sdr/#evar1) page name, [`eVar2`](/implementation/sdr/#evar2) page type, [`eVar3`](/implementation/sdr/#evar3) site section (`wiki`, `shop` or `media`), [`eVar4`](/implementation/sdr/#evar4) site subsection (`none` when the page has none, so the previous page's value can't carry over), [`eVar6`](/implementation/sdr/#evar6) page language, [`eVar9`](/implementation/sdr/#evar9) page URL without decoration, [`eVar10`](/implementation/sdr/#evar10) the full page URL, [`eVar11`](/implementation/sdr/#evar11) browser language. The [props](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/prop) count things on the hit where they happen: on page views [`prop1`](/implementation/sdr/#prop1) page name, [`prop2`](/implementation/sdr/#prop2) page type, [`prop3`](/implementation/sdr/#prop3) site section, [`prop4`](/implementation/sdr/#prop4) site subsection and [`prop9`](/implementation/sdr/#prop9) page URL; on every other request [`prop21`](/implementation/sdr/#prop21) (and [`eVar21`](/implementation/sdr/#evar21)) the interaction (`cart add`, `media start`…), [`prop41`](/implementation/sdr/#prop41) the video title, [`prop22`](/implementation/sdr/#prop22) the link name. A prop and its eVar share a number wherever both exist. Because each request carries its own context, no report depends on a value carried over from an earlier hit.

## Seeing it work

- **Event log → Web SDK tab.** Each entry is the payload as the SDK prepared it just before sending ([Adobe: onBeforeEventSend](https://experienceleague.adobe.com/en/docs/experience-platform/collection/js/commands/configure/onbeforeeventsend)), after its own enrichment, labelled with where it was meant to go. It is not proof that anything was received.
- **DevTools → Network**, filtered on `/ee/` ([step by step, for GA4 and Adobe](/data-quality/checking-analytics-calls-in-devtools/)), which shows both `interact` and `collect` requests. These are the real POST requests. The request body is the SDK's payload. The response to an `interact` request is the mock Edge's reply, including a `lab:received` handle echoing what arrived; a `collect` request gets an empty 204 reply.
- **Adobe Experience Platform Debugger.** The browser extension sees the calls the same way.
- **Cookies.** After the first request, look for `kndctr_MARKDLAB000000000000000_AdobeOrg_identity` under Application → Cookies. Its value is encoded in the format the Web SDK expects, so the SDK treats the visitor as identified and can use `sendBeacon`; the ECID inside it is a fake one made up by the mock.

## Modes

The behaviour is controlled by the `PUBLIC_WEBSDK_MODE` build variable:

| Mode | Behaviour |
|---|---|
| `mock` (default) | Real SDK, requests answered by this site's stand-in Edge |
| `cancel` | Real SDK builds and logs each request, then `onBeforeEventSend` returns `false`, so nothing is sent at all |
| `live` | Real datastream and org IDs; data goes to Adobe |
| `off` | Web SDK not loaded |

## What it can't show

A mock Edge validates the client side of an implementation: payload shape, event timing, identity behaviour and the data layer to XDM mapping. Anything that happens on Adobe's side is out of reach:

- **No datastream processing.** Data Prep mappings, datastream overrides and schema validation don't run, so an XDM field that doesn't exist in your schema won't be flagged.
- **No reports.** Nothing reaches Analytics, Customer Journey Analytics or Platform.
- **No personalization.** Target and Journey Optimizer decisions need the real Edge.
- **Fake identity.** The ECID is random and only meaningful to this site.
- **Variable settings.** eVar expiration and allocation, prop pathing and classifications are report suite settings. The mock shows what each request carries, not how Adobe credits or reports it. The intended settings (the context eVars: Never expires, Most recent allocation; the previous page, interaction and link eVars have their own settings in the SDR) still need checking in a real report suite.
- **Video is simplified.** Media events go as link calls, not through Adobe's Streaming Media collection.

For those, the same bridge works unchanged in `live` mode once there's a real datastream to send to.

## Further reading

- [Install the Web SDK using the JavaScript library](https://experienceleague.adobe.com/en/docs/experience-platform/collection/js/install/library)
- [`edgeDomain` configuration](https://experienceleague.adobe.com/en/docs/experience-platform/collection/js/commands/configure/edgedomain)
- [`onBeforeEventSend` configuration](https://experienceleague.adobe.com/en/docs/experience-platform/collection/js/commands/configure/onbeforeeventsend)
