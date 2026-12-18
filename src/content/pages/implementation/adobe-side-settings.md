---
title: "Adobe-Side Settings: What Happens After the Hit Is Sent"
description: "The settings that live inside Adobe Analytics and never appear in the browser: processing rules, marketing channels, classifications, bot rules and more, with the decision for each and the reason."
pubDate: 2026-11-29
updatedDate: 2026-11-29
category: Implementation artifacts
tags: [SDR, Adobe Analytics, processing rules, marketing channels, classifications, bot rules, governance]
platform: Adobe
order: 4.5
---

| Property | Value |
|---|---|
| Version | 0.1 |
| Status | <span class="lozenge yellow">Draft</span> |
| Updated | November 29, 2026 |
| Goes with | [Solution design reference (SDR)](/implementation/sdr/) 1.6 |

**The SDR says what the site sends. This page says what Adobe does with it afterwards.** Some settings live inside Adobe Analytics and never appear in the browser. They can change the data without a single line of the site changing, so they need to be written down in the same place as the variables.

<div class="panel warn">

**This is a design, not a configuration.** I don't have an Adobe account for this site, so there is no report suite and none of these settings exist. Each row is what I would set, and why. The site's Adobe side is a workaround described in [Testing the Adobe Web SDK without an Adobe account](/data-quality/testing-adobe-web-sdk-without-an-adobe-account/).

</div>

## Why this page exists

- **A scan can't see these settings.** The [SDR compliance checker](/data-quality/sdr-compliance-checker/) reads what the browser sends. It can't tell whether a processing rule later overwrote a value or a bot rule removed the hit.
- **They are where data changes quietly.** A rule added in the admin screens changes reports from that day on, and no release note says so.
- **Silence looks like an oversight.** An SDR with no word on processing rules leaves a reviewer guessing. "None, and here is why" is an answer.

## The settings

| Setting | Decision | Why |
|---|---|---|
| **Processing rules** | None. | Processing rules are mostly used to copy context data into [props](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/prop) and [eVars](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/evar) ([Adobe: processing rules overview](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/processing-rules/pr-overview)). This site names each prop, eVar and event directly in the hit, which Adobe supports for the Web SDK ([Adobe: data object field mapping](https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/data-var-mapping)). So there is nothing for a rule to map. |
| **Datastream** | One datastream with the Adobe Analytics service switched on, pointing at the report suite. No field mapping in the datastream. | The datastream is where the Web SDK's data is routed to Adobe products ([Adobe: configure datastreams](https://experienceleague.adobe.com/en/docs/experience-platform/datastreams/configure)). Keeping mapping out of it means the hit the browser sends is the hit Analytics receives. |
| **eVar expiry and allocation** | As listed for each eVar in the [SDR](/implementation/sdr/). | These are report suite settings, not part of the hit ([Adobe: conversion variables](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/conversion-variables/conversion-var-admin)). The SDR is the record; the admin screen must match it. |
| **Success event types** | Counter for every event except [event8](/implementation/sdr/#event8) and [event15](/implementation/sdr/#event15), which are Numeric. | A numeric event adds up the value sent with it, which the two video-seconds events need ([Adobe: success events](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/conversion-variables/success-event)). The site sends both now, as `event8=12` style values in the events string (video seconds watched, and the video length on a start); the tests check what the browser sends, not how a report suite adds them up. |
| **Merchandising eVar** | [eVar26](/implementation/sdr/#evar26) (product list): merchandising on, product syntax, expires on purchase. | It ties the list to the product it was found in, until that product is bought ([Adobe: merchandising eVars](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/evar-merchandising)). Proposed, not sent yet. |
| **Marketing channels** | One rule per channel, each testing what the tracking code starts with. Email is `em`. | The tracking code puts the channel first (`em-1234-2026-fall-sale`), so a rule can use "starts with" and not "contains". Channels are defined by marketing channel processing rules ([Adobe: get started with marketing channels](https://experienceleague.adobe.com/en/docs/analytics/components/marketing-channels/c-getting-started-mchannel)). |
| **Classifications** | The tracking code is classified into channel, campaign name and creative, from an uploaded file. | One short code is collected and the readable detail is added afterwards, so it can be corrected without touching the site ([Adobe: classifications overview](https://experienceleague.adobe.com/en/docs/analytics/components/classifications/classifications-overview)). |
| **Bot rules** | Standard IAB bot filtering on. | Adobe recommends it as the minimum ([Adobe: bot rules](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/bot-removal/bot-rules)). Adobe Analytics filters bots itself and does not use the bot score the Edge Network adds ([Adobe: bot detection for datastreams](https://experienceleague.adobe.com/en/docs/experience-platform/datastreams/bot-detection)), so this is set in the report suite. |
| **Internal URL filters** | `markdanalytics.ca`. | It tells Adobe which referrers are the site itself, so traffic source reports are not filled with internal clicks ([Adobe: internal URL filters](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/internal-url-filter-admin)). |
| **Duplicate orders** | Rely on `purchaseID`, which the site sends with every order. | Adobe removes a repeated order with the same ID ([Adobe: purchaseID](https://experienceleague.adobe.com/en/docs/analytics/implementation/vars/page-vars/purchaseid)). The site also refuses to send the same order twice. |
| **VISTA rules** | None. | A VISTA rule is custom server-side logic written by Adobe ([Adobe: VISTA rules](https://experienceleague.adobe.com/en/docs/analytics/technotes/vista)). Nothing here needs one. |
| **Currency** | Canadian dollars. | The demo store's prices are in CAD. Set in the report suite's general settings ([Adobe: general account settings](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/general-acct-settings-admin)). |

## Still to decide

- **The other channel codes.** Only email (`em`) is fixed. Paid search, social, display and affiliates need their own short codes before the channel rules can be written.
- **IP exclusion.** Whether to exclude my own visits ([Adobe: exclude by IP address](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/exclude-ip)).
- **Paid search detection.** Only needed if the site ever buys search ads ([Adobe: paid search detection](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/paid-search-detection/paid-search-detection)).
- **Report suite time zone.**

## If a processing rule is ever added

It gets a row on this page first: what it changes, why the site can't send the value itself, and the date. Adobe's own advice is to test a processing rule in a development report suite before enabling it in production ([Adobe: processing rules overview](https://experienceleague.adobe.com/en/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/processing-rules/pr-overview)).

## The Google side

GA4 has its own settings that sit outside the site and the container:

- **Custom dimensions.** An event parameter (e.g. `link_name`) appears in reports only after it is registered as a custom dimension ([Google: custom dimensions and metrics](https://support.google.com/analytics/answer/14240153)).
- **Enhanced measurement.** GA4 can send some events by itself. On this site it sends its own `scroll` and `view_search_results` beside the site's `page_scroll` and `search` ([Google: enhanced measurement events](https://support.google.com/analytics/answer/9216061)). The container also sends events named `file_download` and `form_start`, and Enhanced measurement can send both of those names too, so one action could count twice, depending on the stream's switches. Whether to switch those off is still to decide.
- **Custom dimensions to register for the article, video and promotion parameters.** All are event-scoped except `promotion_name`, which is item-scoped (the SDR gives each scope). Article: `content_title`, `content_name`, `content_id`, `content_title_length`, `content_character_count` (`content_author`, `content_section` and `content_publish_date` were already sent). Video: `video_name`, `video_id`, `video_author`, `video_subject`, `video_publish_date`, `video_title_length`, `video_length_type` (`video_title`, `video_duration`, `video_current_time` and `video_percent` were already sent). Promotions: `promotion_name` (item-scoped). Lead: `form_topic`. Link names: `link_name`, `link_region`. Registering is a change in GA4's admin screens, not in the site.

## How this page is kept honest

At each periodic audit, every row here is compared with the admin screens by hand, and any difference is either corrected or written down. It is the one part of the [implementation map](/process/implementation-map/) that a browser-based check cannot cover.
