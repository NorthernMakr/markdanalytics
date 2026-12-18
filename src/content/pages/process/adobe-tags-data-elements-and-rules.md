---
title: "Adobe Tags (Launch): Building Data Elements and Rules"
description: "How I build data elements and rules in Adobe Experience Platform Tags for a Web SDK implementation, the classic Analytics extension equivalent, and the rule practices I follow, with the reason for each."
pubDate: 2026-12-10
category: Analytics practice
tags: [Adobe Tags, Launch, data elements, rules, Web SDK, Adobe Analytics]
platform: Adobe
---

**Data elements say where a value comes from. Rules say when to send it and what to send.** Everything else in a Tags property supports those two. Adobe renamed Launch to Adobe Experience Platform Tags, and most practitioners still call it Launch, so this page uses both names.

This is the detail behind the "Data elements" and "Rules" boxes in stream 2 of the [implementation map](/process/implementation-map/). The [Web SDK implementation workflow](/process/web-sdk-implementation-workflow/) puts these steps in order, from access through publishing; this page is about building them well.

<div class="panel warn">

**This site has no Tags property.** I don't have an Adobe account for it, so a bridge script does what the rules below would do, and a stand-in Edge Network receives the requests ([how that works](/data-quality/testing-adobe-web-sdk-without-an-adobe-account/)). The last section of this page maps each rule to that script. The rules here are the design I would build in a real property.

</div>

## Three building blocks

| Block | Answers | Example on this site's design |
|---|---|---|
| Extension | Which library and which tool | Adobe Client Data Layer, Adobe Experience Platform Web SDK |
| Data element | Where does this value come from? | `page.name` from the data layer |
| Rule | When does something happen, and what do we send? | When `cart add` is pushed, send a commerce event |

A rule has four parts. Events are joined with OR, so any one of them starts the rule. Conditions are joined with AND. An exception is a NOT condition. Actions run in the order you set ([Adobe: rules](https://experienceleague.adobe.com/en/docs/experience-platform/tags/ui/rules)).

## Data elements

A data element is a named value that rules and scripts can reuse. Adobe calls data elements "the building blocks for your data dictionary" ([Adobe: data elements](https://experienceleague.adobe.com/en/docs/experience-platform/tags/ui/data-elements)). In a rule field you reference one as `%page name%`. In custom code you use `_satellite.getVar('page name')`.

### The types I use

- **Data layer computed state** (Adobe Client Data Layer extension) for anything in `adobeDataLayer`. It returns the merged state, or the value at a path (e.g. `page.name`) ([Adobe: Client Data Layer extension](https://experienceleague.adobe.com/en/docs/experience-platform/tags/extensions/client/client-data-layer/overview)). Adobe notes that Core's JavaScript Variable type can't read the Client Data Layer, so this is the type to use.
- **Query string parameter** for a campaign code (e.g. `cid`), and **Constant** for values that never change in one environment.
- **Variable** (Web SDK extension) to hold the payload: one for `xdm` and one for `data`. Rules fill it with the Update variable action, and Send event sends it ([Adobe: Web SDK data element types](https://experienceleague.adobe.com/en/docs/experience-platform/tags/extensions/client/web-sdk/data-element-types)).
- **Identity map** (Web SDK extension), once a signed-in customer ID is in scope.
- **Custom code** only when nothing else can do it. More on that below.

### How I set them up, and why

1. **One data element per data layer key, named after its source.** `dl - page.name`, `qs - cid`, `var - xdm`. Anyone can read the name and know where the value comes from, and it matches the "data layer source" field of the [variable record](/process/#variable-documentation). The data element list sorts by source, so finding one in a property with 150 of them takes seconds.
2. **Read the data layer, never the page's HTML.** A data element that scrapes the third `<span>` in `.price` breaks the next time the page is redesigned, and nothing warns you. The data layer is the contract with the developers ([why a data layer](/basics/what-is-a-data-layer/)).
3. **Leave storage duration at None unless the SDR says otherwise.** Adobe offers None, Page view, Session (session storage until the tab closes) and Visitor (local storage, with no end date). How long a value gets credit belongs to the [eVar](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/evar)'s expiry in the report suite, which the [SDR](/implementation/sdr/) records. Storing it in the browser as well gives you two persistence rules that can disagree, and Session or Visitor storage writes to the visitor's browser, which is a [consent](/process/consent-handling/) question.
4. **Set a default value only when the SDR names one.** Adobe points out that tools treat an empty value differently, and that some teams send a placeholder (e.g. "none"). This site does that deliberately for subsection (`none` in [eVar4](/implementation/sdr/#evar4) and [prop4](/implementation/sdr/#prop4)), so a hit can't keep an earlier page's value. Where the SDR names no default, an empty value stays empty, so a missing value shows up as a gap and doesn't hide behind a placeholder.
5. **Fix case at the source.** Force lowercase works, but a value that arrives in the wrong case is a data layer defect. If the tag fixes it quietly, the defect also reaches every other tool that reads the data layer, GTM included.
6. **Keep custom code small, and always return a value.** Without a `return`, a custom code data element resolves to `undefined`, and Tags falls back to a stored value and then to the default (same Adobe page). Custom code also hides logic from anyone reading the specification, so each one gets a comment saying why it exists and which SDR row it serves.
7. **Delete what nothing uses.** Adobe notes that a data element no rule references is not loaded on any page. It still clutters the list and confuses the next person, so it goes in the periodic review with retired variables.

## Rules for a Web SDK property

With the Web SDK, most rules follow one pattern: a data layer event starts the rule, Update variable builds the payload, and Send event sends it.

| Rule | Event | Actions |
|---|---|---|
| `websdk - page loaded - send page view` | Data layer push: `page loaded` | Update variable: `web.webPageDetails` (name, URL, site section) and the page eVars and props in `data`. Send event, type `web.webpagedetails.pageViews` |
| `websdk - product viewed - send` | Data layer push: `product viewed` | Update variable: `commerce.productViews.value` = 1, `productListItems`, a web interaction type, `prodView` in the events list. Send event |
| `websdk - cart add - send` | Data layer push: `cart add` | Same shape: `commerce.productListAdds`, `scAdd` |
| `websdk - link clicked - send` | Data layer push: `link clicked` | Update variable: link name and location ([prop22](/implementation/sdr/#prop22)/[eVar22](/implementation/sdr/#evar22), [prop23](/implementation/sdr/#prop23)/[eVar23](/implementation/sdr/#evar23)), [`event5`](/implementation/sdr/#event5). Send event with **Document will unload** ticked |
| `websdk - consent choice - set consent` (planned) | The banner's choice | Set consent, then the consent choice event |

The Send event action takes an event type, an `xdm` payload and a `data` payload. The `data` payload is for tools that don't need an XDM schema (e.g. Adobe Analytics). **Document will unload** makes "sure that the event reaches the server even if the user navigates away from the page", and Adobe warns that DevTools can show those requests as canceled when they did arrive ([Adobe: Send event](https://experienceleague.adobe.com/en/docs/experience-platform/tags/extensions/client/web-sdk/actions/send-event)).

The three Adobe rules on [how hits are built](/data-quality/testing-adobe-web-sdk-without-an-adobe-account/#xdm-mapping) apply to every rule here: one events list per hit, an interaction type on every hit that isn't a page view, and products only with an event.

### The classic Analytics extension

A property that still runs AppMeasurement through the Adobe Analytics extension has the same structure, with three actions in place of two:

1. **Set Variables:** page name, eVars, props, events and products, from data elements.
2. **Send Beacon:** `s.t()` counts a page view and `s.tl()` doesn't; a link call also needs a type (custom, download or exit) and a name ([Adobe: Analytics extension](https://experienceleague.adobe.com/en/docs/experience-platform/tags/extensions/client/analytics/overview)).
3. **Clear Variables:** last, in every rule that sends a beacon. Without it, a link call later on the same page carries the variables the previous rule set. Adobe's advice for pages with more than one beacon is to "rely on rules to set and clear your variables".

## Rules best practices

Each of these comes from something that went wrong on a real property.

1. **Name rules so the list reads like a table of contents.** I use `platform - trigger - what it does`, as in the table above. A property with 100 rules is a long list, a library review shows the names and little else, and with debug mode on the browser console logs each rule by name. A good name is how you find the rule that fired.
2. **One business event, one rule, one send.** If two rules listen for the same trigger and both send, the event is counted twice. When a new requirement touches an event that is already sent, add to the existing rule rather than writing a second one.
3. **Trigger on data layer events, not on clicks or the page's HTML.** The developer knows when the data is ready, and the data layer push says so. A click rule can fire before the product data exists, and a CSS selector breaks when the page is redesigned. A direct call rule (`_satellite.track('name')`, with an optional detail object) is a fallback for a site with no data layer, but it ties the site's code to Tags ([Adobe: satellite object](https://experienceleague.adobe.com/en/docs/experience-platform/tags/client-side/satellite-object)).
4. **Keep rules thin.** Values come from data elements, so a rule says when and what, not how to work a value out. Conditions decide scope (e.g. which page type, which site, etc.) and never rebuild a value.
5. **Use rule order only when it matters, and keep it simple.** Every rule defaults to order 50, and lower numbers run first. Rules with the same number "run in no particular order", and rules "are fired in order, but do not necessarily finish in the same order". Adobe recommends staying between 1 and 100 ([Adobe: rules](https://experienceleague.adobe.com/en/docs/experience-platform/tags/ui/rules)). I give the consent rule a low number, so it runs before anything sends, and leave the rest at 50.
6. **Turn on rule component sequencing.** With "Run rule components in sequence" switched on in the property settings, a rule's conditions and actions run one after the other, and if one fails or times out (2,000 ms by default) the rest of that rule stops. With it off, asynchronous actions can run in parallel (same Adobe page). Sequencing makes a rule behave the way it reads.
7. **Avoid custom code actions.** When one is unavoidable, it gets a comment, a reviewer and a line in the specification. Custom code is where the logic nobody documented ends up.
8. **Don't use environment conditions to keep test data out of production.** Each Tags environment points at its own datastream ([datastreams](/process/datastreams/#6-connecting-tags)), and that is the setting that keeps test data apart.
9. **Every rule traces back to an SDR row.** When a variable is retired, its rule is disabled and then removed in the next library. A rule that no row explains is a defect.
10. **Publish through the library flow, and test each build.** Development, then Staging, then Production, with the checks in the [workflow](/process/web-sdk-implementation-workflow/#12-submit-and-test-the-staging-build). Adobe's reminder applies: "Changes do not take effect until they are published."

## Testing a rule

1. In the browser console, run `_satellite.setDebug(true)` and reload. The console then shows each rule's events, conditions and actions as they run ([checking calls in DevTools](/data-quality/checking-analytics-calls-in-devtools/#use-the-console)).
2. Do the action once. Check that the rule fired once and that one request left the page.
3. Read the payload against the SDR row: the event type, the events list and each variable.
4. Do a second action on the same page, and check that it doesn't carry the first one's values.
5. Run `_satellite.setDebug(false)` when you're done, since the setting stays on in that browser.

## On this site

There is no Tags property here, so the rules above are code in one bridge script, `/lab/websdk-bridge.js`. The page's helper pushes each event to `adobeDataLayer` and hands the same event to the bridge, which builds the `xdm` and `data` payloads and calls `alloy("sendEvent")` itself.

| Rule in a Tags property | On this site |
|---|---|
| Data layer push event | The page's `lab.adobe()` helper, which pushes to `adobeDataLayer` and passes the same event to the bridge |
| Data elements | `labPage` (the page object) and the pushed event |
| Update variable | The mapping functions that build `xdm` and `data` |
| Send event, Document will unload | `alloy("sendEvent")`, with `documentUnloading` on every hit except the page view |
| Rule order and sequencing | Code order in one script |

That's why the "Data elements" and "Rules" boxes on the [implementation map](/process/implementation-map/) are marked simulated. The script proves the payloads; it can't show a Tags property's settings, its library builds or its publishing flow.

## Sources

- Adobe Experience League: [Data elements](https://experienceleague.adobe.com/en/docs/experience-platform/tags/ui/data-elements) · [Rules](https://experienceleague.adobe.com/en/docs/experience-platform/tags/ui/rules) · [Web SDK data element types](https://experienceleague.adobe.com/en/docs/experience-platform/tags/extensions/client/web-sdk/data-element-types) · [Update variable](https://experienceleague.adobe.com/en/docs/experience-platform/tags/extensions/client/web-sdk/actions/update-variable) · [Send event](https://experienceleague.adobe.com/en/docs/experience-platform/tags/extensions/client/web-sdk/actions/send-event) · [Client Data Layer extension](https://experienceleague.adobe.com/en/docs/experience-platform/tags/extensions/client/client-data-layer/overview) · [Adobe Analytics extension](https://experienceleague.adobe.com/en/docs/experience-platform/tags/extensions/client/analytics/overview) · [Satellite object](https://experienceleague.adobe.com/en/docs/experience-platform/tags/client-side/satellite-object)
