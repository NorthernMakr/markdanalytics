---
title: "Setting Up Variables in Adobe Analytics, CJA and GA4"
description: "The same value, page type, set up three ways: as an eVar in Adobe Analytics, a schema field and data view component in Customer Journey Analytics, and a custom dimension in GA4. What you configure, what you send, and where the reporting behaviour lives."
updatedDate: 2026-12-18
pubDate: 2026-11-15
category: Analytics practice
tags: [variables, eVars, XDM, data views, custom dimensions, Adobe Analytics, Customer Journey Analytics, GA4]
platform: Both
order: 2
---

Each element of the page's [data layer](/basics/what-is-a-data-layer/) is mapped to a variable in each analytics tool. The data layer gives the value a plain, readable name: the kind of page (e.g. `home`, `product detail`, `article`, etc.) is `page.type`. The tags then map that element to [`eVar2`](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/evar) in Adobe Analytics, to a named schema field in Customer Journey Analytics (CJA), and to the named event parameter `page_type` in GA4. An eVar is one of Adobe Analytics' numbered custom variables; it keeps its value for later hits. To see it on this page, click the **Event log** button in the bottom-right corner: the `page_data_ready` entry on the `dataLayer` tab and the `page loaded` entry on the `adobeDataLayer` tab both hold `page.type` with the value `article`. This page follows that one mapping through all three, to show what "setting up a variable" means in each. It's the detail behind stream 1 of the [implementation map](/process/implementation-map/).

## The three side by side

Every example in this table is this page's own `page.type`, which holds `article` here.

| | Adobe Analytics | Customer Journey Analytics | GA4 |
|---|---|---|---|
| The variable is | A numbered slot: [`eVar2`](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/evar) | A named schema field: `_yourTenantId.page.type` | A named event parameter: `page_type` |
| Defined in | The report suite: `eVar2`, named "Page type" | The XDM schema (`page.type` under your tenant ID), then the data view (a "Page type" dimension) | Custom definitions in the property: a "Page type" custom dimension on `page_type` |
| The tags send | `data.__adobe.analytics.eVar2: "article"` | `xdm._yourTenantId.page.type: "article"` | `page_type: "article"` on the event |
| Behaviour is set | On `eVar2`, in the report suite: never expires, most recent allocation | On the "Page type" component, in the data view: persistence is off by default | By scope: `page_type` is event-scoped |
| Meaning lives in | The [SDR](/implementation/sdr/) row for `eVar2` | The field name, `page.type` | The parameter name, `page_type` |

The CJA column is illustrative: this site doesn't send page type as XDM (see [What this site does](#what-this-site-does)).

## Adobe Analytics

1. **Choose the variable type.** An eVar persists and takes credit for later events; a prop applies only to the hit it's set on; a success event counts something ([Adobe: eVars](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/evar), [props](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/prop), [success events](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/conversion-variables/success-event)).
2. **Configure it in the report suite.** Give the slot its name and, for an eVar, its expiration and allocation. These are report suite settings, not page code, so they're recorded in the [SDR](/implementation/sdr/). For page type on this site: `eVar2`, never expires, most recent allocation (the analyst narrows it in Workspace).
3. **Send the value from the tags.** With the Web SDK, Adobe's recommended way to set eVars, props and events is the `data` object ([Adobe: set up Analytics with the Web SDK](https://experienceleague.adobe.com/en/docs/platform-learn/implement-web-sdk/applications-setup/setup-analytics)):

   ```js
   alloy("sendEvent", {
     data: { __adobe: { analytics: { eVar2: "article" } } }
   });
   ```

4. **Let standard fields map themselves.** Standard XDM fields (e.g. the page name, commerce events, etc.) map to Analytics variables automatically, so they need no eVar (same Adobe page).

The same Adobe page lists two older routes, Analytics processing rules and mapping schema fields directly to variables, as no longer recommended. It also notes that, as of May 2024, an XDM schema is no longer required to implement Analytics with the Web SDK.

## Customer Journey Analytics

CJA has no numbered slots. It reports on datasets in Adobe Experience Platform, and every dataset is built on an XDM schema.

1. **Add the field to the schema.** Use Adobe's standard field groups first and add your own field only when no standard one fits. Fields your organisation defines sit under your tenant ID, which keeps them from colliding with Adobe's ([Adobe: namespacing in XDM](https://experienceleague.adobe.com/en/docs/experience-platform/xdm/schema/namespaces)).
2. **Create the dataset and point the datastream at it.** The datastream gets the Adobe Experience Platform service, with your dataset as its event dataset ([Adobe: ingest data via the Web SDK](https://experienceleague.adobe.com/en/docs/analytics-platform/using/cja-data-ingestion/ingest-use-guides/edge-network/aepwebsdk)).
3. **Send the value as XDM.** The field name carries the meaning. (Illustrative: this site doesn't send this field.)

   ```js
   alloy("sendEvent", {
     xdm: { _yourTenantId: { page: { type: "article" } } }
   });
   ```

4. **Create a connection, then a data view.** The connection brings the dataset into CJA. The data view is where a schema field becomes a dimension or metric in Analysis Workspace (same ingest guide).
5. **Set behaviour on the component.** Persistence is off by default, so a dimension relates only to metrics in the same event. Turning it on means choosing an allocation and an expiration ([Adobe: persistence component settings](https://experienceleague.adobe.com/en/docs/analytics-platform/using/cja-dataviews/component-settings/persistence)).

The difference that matters most: in Adobe Analytics, expiration and allocation are decided in the report suite before data is collected. In CJA they're data view settings, and a data view lets you change them without changing the schema or re-implementing ([Adobe: data views overview](https://experienceleague.adobe.com/en/docs/analytics-platform/using/cja-dataviews/data-views)).

One caution for a site that starts with Analytics: it doesn't need a custom schema to send to Analytics alone, but values sent only in the `data` object don't reach the Platform dataset unless they're mapped into XDM ([Adobe: set up Analytics with the Web SDK](https://experienceleague.adobe.com/en/docs/platform-learn/implement-web-sdk/applications-setup/setup-analytics)). An eVar that is sent only in `data` and never mapped doesn't reach CJA through the Web SDK dataset.

## GA4

1. **Send the value as an event parameter.** In Google Tag Manager, a data layer variable reads `page.type` and the Google tag sends it as `page_type`. Values about the user go as user properties; values about a product go inside the `items` array.
2. **Register it as a custom dimension.** GA4 collects the parameter either way, and it reaches the BigQuery export if the export is switched on ([Google: BigQuery Export schema](https://support.google.com/analytics/answer/7029846?hl=en)). Registering is what makes it usable in GA4 reports, 24 to 48 hours later ([Google: dimensions and metrics](https://support.google.com/analytics/answer/14240153?hl=en)). Register before launch, so reports have the data from day one.
3. **Pick the scope.** Event scope reports on a parameter of an event, user scope on a property of the user, and item scope on a product inside the `items` array of an ecommerce event (same Google page). Page type is event-scoped.
4. **Mind the limits.** A standard property allows 50 event-scoped, 25 user-scoped and 10 item-scoped custom dimensions (same Google page), so registration goes through the [change process](/process/#adding-or-changing-a-variable) like any Adobe slot.

**Compared with Adobe Analytics:** both tools need the variable set up in the admin console before it shows in reports, so in both the setup belongs before launch. What differs is a value sent too early. GA4 still collects the parameter, so the BigQuery export has it. In Adobe Analytics each eVar is enabled or disabled in the report suite ([Adobe: conversion variables](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/conversion-variables/conversion-var-admin)), and Adobe's guide to list variables says a disabled variable collects no data even when the implementation sends it ([Adobe: list variables](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/conversion-variables/list-var-admin)). That page is about list variables, and I have not confirmed the same behaviour for eVars. I'd still enable the eVar before launch, and plan as if a value sent too early to Adobe could be lost, not just hidden.

A GA4 custom dimension has no expiration or allocation to configure. Its scope says what it describes (an event, a user or an item), not how long it gets credit. How key events are credited to traffic sources is a separate setting ([Google: attribution settings](https://support.google.com/analytics/answer/10597962)).

## What this site does

| Tool | Status | How page type is set up here |
|---|---|---|
| Adobe Analytics | Simulated | `eVar2` in the `data` object on every hit, next to standard XDM for page and commerce data. The report suite settings exist only as a design in the SDR |
| CJA | Not built | Standard XDM fields would reach a dataset; the custom values exist only as eVars, so they wouldn't |
| GA4 | Live | `page_type`, sent by Google Tag Manager on every event, for an event-scoped custom dimension named "Page type" |

<div class="panel warn">

**The Adobe side is a workaround.** I don't have access to an Adobe account for this site, so there is no report suite, datastream or Tags property. A script does the mapping an Adobe Tags rule would do, and a stand-in Edge Network receives the requests. That proves what the browser sends, not how Adobe processes it. See [Testing the Adobe Web SDK without an Adobe account](/data-quality/testing-adobe-web-sdk-without-an-adobe-account/).

</div>

To make this site CJA-ready, each custom value (e.g. page type, section, the language variables, etc.) would need to reach the dataset in one of three ways: a named field in a schema, sent in the `xdm` object alongside the eVar; datastream mapping, which maps fields of the `data` object into the schema ([Adobe: data object mapping](https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/data-var-mapping)); or the Analytics source connector, which brings report suite eVars into Platform ([Adobe: combining report suites in CJA](https://experienceleague.adobe.com/en/docs/analytics-platform/using/cja-usecases/aa-data/combine-report-suites)). A custom schema is not needed if the data only goes to Analytics.
