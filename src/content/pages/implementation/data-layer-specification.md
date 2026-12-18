---
title: "Sample Spec: Data Layer Specification"
description: "The data layer specification for markdanalytics.ca and its demo sites: every object, key, type and allowed value, with load order, naming rules and how the spec is enforced."
pubDate: 2026-11-02
updatedDate: 2026-12-08
category: Implementation artifacts
tags: [specifications, data layer, dataLayer, ACDL, developers]
platform: Both
order: 6
---

| Property | Value |
|---|---|
| **Document** | Data layer specification, markdanalytics.ca |
| **Version** | 1.9, 8 December 2026 |
| **Status** | Live; section 6.11 (mobile app) is proposed |
| **Owner** | Mark Dykeman, analytics lead |
| **Audience** | Developers building pages; analysts mapping tags |
| **Related** | [SDR](/implementation/sdr/), [SDR for developers](/implementation/sdr-developers/), [product page spec](/implementation/product-page-specification/) |

## 1. Purpose

This document defines what every page on markdanalytics.ca, the Taiga Supply Co. demo store and the Balsam Daily demo news site must expose to analytics. It's written in terms of the data layer only. How each value reaches Adobe Analytics or GA4 is in the [SDR](/implementation/sdr/), so a change of analytics tool doesn't change this document.

## 2. The two arrays

| Array | Read by | Shape |
|---|---|---|
| `window.dataLayer` | Google Tag Manager | Objects with an `event` key; GA4 recommended event names and parameters |
| `window.adobeDataLayer` | Adobe Client Data Layer, Adobe Tags, the Web SDK bridge | Objects with an `event` key; Adobe-style event names and XDM-shaped objects |

Both arrays are created in the page `<head>`, before any tag manager. Both get the same page object. Interaction events are pushed to both, each in its own platform's conventions.

## 3. Load order

1. Create `dataLayer` and `adobeDataLayer` if they don't exist.
2. Push the page object: `page_data_ready` to `dataLayer`, `page loaded` to `adobeDataLayer`.
3. Load Adobe Tags (or the Web SDK bridge), then GTM.

The page object must be in place before step 3, so no tag can fire before the data it needs exists. Pages must not push the page object again later.

## 4. Rules for every field

- **Names:** camelCase keys, grouped by object (`page.*`, `user.*`, `content.*`, `product.*`, `checkout.*`). GA4 event parameters use Google's snake_case names.
- **Types:** numbers are numbers (`129`, not `"129"`); dates are ISO 8601 (`2026-10-29`); booleans are `true`/`false`.
- **Language:** every value is in English, whatever the page language, except `page.path`, which is the real address. Never use translated display text as a value.
- **Case:** values from fixed lists are lowercase (`product detail`, `shop`).
- **Nothing that directly identifies a person:** no names, email addresses, phone numbers, street addresses or free text typed by visitors. Pseudonymous identifiers (e.g. the ECID, a customer ID, etc.) are allowed in the analytics tools, and must not be joined to identifying data there (BR-10). Keys named `email`, `phone`, `address`, `message`, `firstName`, `lastName`, `fullName` or `password` are rejected (section 9).
- **Absent, not empty:** leave out a key that doesn't apply. Don't send `""` or `null` placeholders.

## 5. Page object (every page)

Pushed once per page, before tag managers load.

| Key | Type | Req. | Allowed values / format | Example | Source |
|---|---|---|---|---|---|
| `page.name` | string | Yes | Lowercase, colon-separated, starts with the section (the site), so wiki pages start with `wiki:` | `shop:product:tidepool-daypack`, `wiki:implementation:sdr` | Template + slug |
| `page.type` | string | Yes | `home`, `article list`, `article`, `section front`, `contact`, `error`, `product listing`, `product detail`, `cart`, `checkout`, `order confirmation`, `search results` | `product detail` | Template |
| `page.section` | string | Yes | Which site the page belongs to: `wiki` (markdanalytics.ca's own pages), `shop`, `media` | `shop` | Template |
| `page.subsection` | string | On the wiki | The level below the site. Wiki: `home`, `basics`, `process`, `implementation`, `data-quality`, `case-studies`, `about`, `contact`, `error`, `site`. Shop: the product category (`packs`, `apparel`, `camp`), on product pages only. Media: the story's news section in English lowercase (`local`, `transportation`, `weather`, `food`, `sports`), on article pages only. Left out where a page has none | `packs` | Template |
| `page.siteName` | string | Yes | One per site | `Taiga Supply Co. (demo)` | Site config |
| `page.path` | string | Yes | The real path, in the page's language | `/fr/boutique/produit/sac-de-jour-tidepool/` | URL |
| `page.language` | string | Yes | `en-CA`, `fr-CA` | `fr-CA` | URL (`/fr/` = French) |
| `page.environment` | string | Yes | `production`, `development` | `production` | Build |
| `page.urlClean` | string | Yes | The address without query string or `#anchor`: site and path only | `https://markdanalytics.ca/implementation/sdr/` | `location.origin + location.pathname`, at page load |
| `user.loginStatus` | string | Yes | `guest` (no logins on this site) | `guest` | Fixed |
| `user.browserLanguage` | string | Yes | As the browser reports it (BCP 47) | `en-US` | `navigator.languages[0]`, at page load |
| `user.languageMatch` | boolean | Yes | Do page and browser language share a primary language? | `false` | Computed at page load |

`page.name` is the reporting key: both language versions of a page send the same name. The section is the site (`wiki`, `shop`, `media`) and on the wiki the subsection follows it, so what used to be the section (`implementation:sdr`) is now `wiki:implementation:sdr`. The full address, with search terms and campaign IDs, isn't a data layer key: tags read it from the browser (`location.href`; GA4 `page_location`).

Example, French product page:

```json
{
  "event": "page_data_ready",
  "page": { "name": "shop:product:tidepool-daypack", "type": "product detail", "section": "shop",
            "subsection": "packs", "siteName": "Taiga Supply Co. (demo)", "path": "/fr/boutique/produit/sac-de-jour-tidepool/",
            "language": "fr-CA", "environment": "production" },
  "user": { "loginStatus": "guest", "browserLanguage": "en-US", "languageMatch": false },
  "product": { "sku": "TG-PK-101", "name": "Tidepool daypack", "category": "packs",
               "subcategory": "daypacks", "price": 129, "currency": "CAD" }
}
```

## 6. Page-type objects

Added to the page object on the page types listed. Values are English on both language versions.

### 6.1 `content` on content-section pages (`page.type` = `article`, `section front`)

| Key | Type | Req. | Format | Example |
|---|---|---|---|---|
| `content.id` | string | Yes | English slug | `how-this-sites-data-layer-works` |
| `content.title` | string | Yes | English title | `How This Site's Data Layer Works` |
| `content.category` | string | Yes | Free text from the post's frontmatter | `Data layer design` |
| `content.publishDate` | string | Yes | ISO date | `2026-10-29` |
| `content.author` | string | Yes | Author's public name | `Mark Dykeman` |

### 6.2 `content` on news stories (`page.name` = `media:article:*`)

| Key | Type | Req. | Format | Example |
|---|---|---|---|---|
| `content.id` | string | Yes | English slug | `ferry-schedule-shakeup` |
| `content.title` | string | Yes | English headline | `Island ferry schedule shakeup adds early sailings, drops late-night run` |
| `content.name` | string | Yes | Short internal name of the story, English | `Ferry schedule rewrite` |
| `content.section` | string | Yes | `Local`, `Transportation`, `Weather`, `Food`, `Sports` | `Transportation` |
| `content.author` | string | Yes | Byline | `Dana Layer` |
| `content.publishDate` | string | Yes | ISO date | `2026-10-28` |
| `content.hasVideo` | boolean | Yes | | `true` |
| `content.videoId` | string | If video | Video ID | `vid-ferry-001` |
| `content.wordCount` | number | Yes | English word count | `128` |
| `content.characterCount` | number | Yes | Characters in the English body text (paragraphs joined by one space), counted when the page is built. The same on both language versions | `770` |

The article length and title length variables in the SDR come from these keys. The title length ([`eVar37`](/implementation/sdr/#evar37)) is counted from `content.title` in tag management, not stored in the data layer.

### 6.3 `product` on product pages (`page.type` = `product detail`)

| Key | Type | Req. | Format | Example |
|---|---|---|---|---|
| `product.sku` | string | Yes | SKU | `TG-PK-101` |
| `product.name` | string | Yes | English product name | `Tidepool daypack` |
| `product.category` | string | Yes | `packs`, `apparel`, `camp` | `packs` |
| `product.subcategory` | string | Yes | Lowercase | `daypacks` |
| `product.price` | number | Yes | Unit price, two decimals at most | `129` |
| `product.currency` | string | Yes | ISO 4217 | `CAD` |

### 6.4 `checkout` on checkout and confirmation pages

| Key | Type | Req. | Values |
|---|---|---|---|
| `checkout.step` | number | Yes | `1` shipping, `2` payment, `3` confirmation |
| `checkout.stepName` | string | Yes | `shipping`, `payment`, `confirmation` |

### 6.5 `previousPage` on every page after the first in a tab

Our Web SDK version of Adobe's [getPercentPageViewed](https://experienceleague.adobe.com/en/docs/analytics/implementation/vars/plugins/getpercentpageviewed) plugin, which Adobe says isn't supported in the Web SDK. `src/scripts/scroll.ts` records how much of each page was on screen; the next page reads it as it loads. It is the previous page in this browser tab. It has no visit timeout, so after a long idle it can carry a page from an earlier visit (Adobe: [a visit does not necessarily coincide with a browser session](https://experienceleague.adobe.com/en/docs/analytics/components/metrics/visits)). Missing on the first page in a tab, or when storage is blocked.

| Key | Type | Req. | Format | Example |
|---|---|---|---|---|
| `previousPage.name` | string | Yes | The previous page's `page.name` | `wiki:implementation:sdr` |
| `previousPage.percentViewed` | number | Yes | Highest percent of the page on screen, 0–100 | `55` |
| `previousPage.initialPercentViewed` | number | Yes | Percent on screen when it loaded, 0–100 | `11` |

### 6.6 Site search (`page.type` = `search results`)

The wiki, the store and the news site each have a search page (`wiki:site:search`, `shop:search`, `media:search`). Each search sends one event, `search` / `search performed`, after the results are listed.

| Key (GA4 / Adobe) | Type | Format | Example |
|---|---|---|---|
| `search_term` / `search.term` | string | What the visitor typed: trimmed, lowercase, 100 characters at most, in the language typed. Sent as `[redacted]` if it looks like an email address or a phone or card number | `rain shell` |
| `search_results` / `search.results` | number | Results found | `2` |
| `search_site` / `search.site` | string | `wiki`, `store` or `media` | `store` |

A redacted term is also replaced in the page address (`?q=[redacted]`) before any tag loads, because Adobe and GA4 both record the page URL. The page still searches for what was typed.

The term is the one value that isn't always English: it's the visitor's own words. `page.language` tells the languages apart. GA4's event name follows Google's [recommended `search` event](https://developers.google.com/analytics/devguides/collection/ga4/reference/events#search).

### 6.7 `campaign` on a landing page that carries a tracking code

| Key | Type | Req. | Format | Example |
|---|---|---|---|---|
| `campaign.trackingCode` | string | No | The value of the `cid` parameter in the address, only when it is lowercase letters, digits and hyphens, 100 characters at most, with no run of 6 or more digits. Anything else is left out | `em-1234-2026-fall-sale` |

It is added to the page object, so it is in both arrays on the landing page view and nowhere else. The Web SDK bridge sends it as the Adobe `campaign` variable on that page view only. The container does not use it: `utm_*` parameters stay in the address, which the page never changes. A `cid` value that looks like personal data (an @ sign, or 6 or more digits in a row) is replaced by `[redacted]` in the address before any tag loads, the same way as a search term (section 6.6).

### 6.8 Video events

Sent on every video event, with the same descriptive fields in both layers. All values are English.

| Key (GA4 / Adobe) | Type | Format | Example |
|---|---|---|---|
| `video_title` / `media.name` | string | English title | `What the new ferry schedule means for commuters` |
| `video_name` / `media.producerName` | string | The producer's name for the cut | `ferry-schedule-explainer-final` |
| `video_id` / `media.id` | string | Video ID | `vid-ferry-001` |
| `video_author` / `media.author` | string | Byline | `Dana Layer` |
| `video_subject` / `media.subject` | string | The story's news section, English | `Transportation` |
| `video_publish_date` / `media.publishDate` | string | ISO date | `2026-10-28` |
| `video_duration` / `media.length` | number | Length in seconds | `30` |
| `video_current_time` / `media.playhead` | number | Playhead in seconds | `12` |
| `video_percent` / `media.milestone` | number | GA4: percent reached on every video event. Adobe: `media.milestone` is on `media milestone` (10, 25, 50, 75, 90) and `media complete` (100) only | `50` |
| not sent / `media.secondsWatched` | number | Adobe only. Seconds actually played since the last video event that reports them (start, milestone, pause, complete). A jump with the seek bar does not count. Left out when it rounds to 0 | `12` |

The title length and the length type (`short` under 360 seconds, otherwise `long`) are worked out in tag management from `media.name` and `media.length`, not stored in the data layer.

### 6.9 Promotions

The store home sends `view_promotion` / `promotion viewed` for each promotion shown, and `select_promotion` / `promotion clicked` when one is clicked. Values are English on both language versions.

| Key (GA4 / Adobe) | Type | Example |
|---|---|---|
| `ecommerce.promotion_id` / `promotion.id` | string | `P-FALL-SHIP` |
| `ecommerce.promotion_name` / `promotion.name` | string | `Free shipping on fall orders` |
| `ecommerce.creative_name` / `promotion.creative` | string | `home_strip_text` |
| `ecommerce.creative_slot` / `promotion.slot` | string | `home_top` |

### 6.10 Contact form lead

`generate_lead` / `form submitted` is pushed once, after the server accepts the message. It carries only the form name (`contact`) and the topic the visitor picked from the list: `form_name`, `form_topic` (GA4) and `form.name`, `form.topic` (Adobe). Never the name, email address or message.

### 6.11 `app` on a mobile app (proposed, not sent by this site)

This site is a web implementation. These keys are designed for a mobile app that doesn't exist yet, so nothing here is sent, checked or enforced today. They are the keys behind [eVar15](/implementation/sdr/#evar15) to [eVar18](/implementation/sdr/#evar18), [event19](/implementation/sdr/#event19) and [event20](/implementation/sdr/#event20) in the [SDR](/implementation/sdr/#mobile-app-proposed). Everything else in this spec keeps its name on the app: `page.name`, `page.type`, `page.section` and `page.subsection` are set for each screen, `page.language` is the language the app is showing, `user.browserLanguage` is filled with the device's language, and `link.name` and `link.region` are set in code when a link is tapped.

| Key | Type | Req. | Format | Example |
|---|---|---|---|---|
| `app.platform` | string | Yes, on the app | `ios`, `android`. A constant per build. The web would send `web`, so one report can split web from app | `ios` |
| `app.version` | string | Yes, on the app | The app release, as dot-separated numbers. Send it on every hit, because old versions stay in use | `4.12.1` |
| `app.osVersion` | string | Yes, on the app | The operating system version, read from the device | `17.2` |
| `app.deviceType` | string | Yes, on the app | `phone`, `tablet` | `phone` |

Two events would also be new (proposed; they are not in the section 8 list, so they stay out of it until they are built):

- **`push notification opened`** when the app opens from a push notification. It carries `campaign.messageId` (the push service's message ID) and the `cid` value from the notification, under the same rules as `campaign.trackingCode` in section 6.7. Adobe: event19.
- **`deep link opened`** when the app opens from a link. It carries `link.url`, read by the app, and the `cid` value from that link under the same rules. Adobe: event20.

An app has no address to read, so the app's own code has to read the link or notification and pass these values. Per the rule in section 9, add them to the allowed lists first, then use them.

## 7. Shared item formats

Every ecommerce event uses the same item shape, so a product looks identical in every event.

**GA4 item** (in `ecommerce.items[]`):

| Key | Type | Example | Notes |
|---|---|---|---|
| `item_id` | string | `TG-PK-101` | SKU |
| `item_name` | string | `Tidepool daypack` | English |
| `item_brand` | string | `Taiga` | |
| `item_category` | string | `packs` | |
| `item_category2` | string | `daypacks` | |
| `item_variant` | string | `Buoy` | Colour, English |
| `price` | number | `129` | Unit price |
| `quantity` | number | `1` | |
| `index` | number | `0` | List events only, zero-based |
| `item_list_id`, `item_list_name` | string | `catalog_packs`, `Catalog: Packs & bags` | List events only |

**Adobe item** (in `productListItems[]`):

| Key | Type | Example |
|---|---|---|
| `SKU` | string | `TG-PK-101` |
| `name` | string | `Tidepool daypack` |
| `quantity` | number | `1` |
| `priceTotal` | number | `129` (unit price × quantity) |
| `currencyCode` | string | `CAD` |
| `productCategories` | array | `[{ "categoryID": "packs" }, { "categoryID": "daypacks" }]` |
| `selectedOptions` | array | `[{ "attribute": "colour", "value": "Buoy" }]` |

## 8. Events

The full list of allowed events. Payloads, triggers and timing for the product page are in the [product page specification](/implementation/product-page-specification/); specs for other pages follow the same format.

| Area | `dataLayer` (GA4) | `adobeDataLayer` | Spec |
|---|---|---|---|
| Page | `page_data_ready` | `page loaded` | This document |
| Product lists | `view_item_list`, `select_item` | `product list viewed`, `product clicked` | Store |
| Product page | `view_item`, `add_to_cart`, `add_to_wishlist` | `product viewed`, `cart add`, `wishlist add` | [Product page](/implementation/product-page-specification/) |
| Cart | `view_cart`, `add_to_cart`, `remove_from_cart` | `cart viewed`, `cart add`, `cart remove` | Store |
| Checkout | `begin_checkout`, `add_shipping_info`, `add_payment_info`, `purchase` | `checkout started`, `checkout step`, `purchase` | Store |
| Promotions | `view_promotion`, `select_promotion` | `promotion viewed`, `promotion clicked` | Store |
| Catalog filter | `filter_applied` | `search filtered` | Store |
| Site search | `search` | `search performed` | Every site (section 6.6) |
| Video | `video_start`, `video_progress`, `video_pause`, `video_seek`, `video_complete` | `media start`, `media milestone`, `media pause`, `media seek`, `media complete` | Media |
| Reading | `scroll_depth` | `content scrolled` | Media |
| Page scroll reach (25/50/75/100%) | `page_scroll` (`percent_scrolled`) | `page scrolled` (`scroll.depth`) | Every page |
| Teaser clicks | `content_click` | `content clicked` | Media |
| Named links | `link_click` (`link_name`, `link_region`, `link_url`) | `link clicked` (`link.name`, `link.region`, `link.url`) | Wiki and store ([product page](/implementation/product-page-specification/)) |
| Downloads | `file_download` (`file_name`, `file_extension`, `link_url`, `link_name`, `link_region`) | `file downloaded` (`file.name`, `file.extension`, `link.name`, `link.region`, `link.url`) | Wiki |
| Links to other sites | `outbound_click` (`link_domain`, `link_url`, `link_name`, `link_region`) | `exit link clicked` (`link.name`, `link.region`, `link.url`) | Wiki |
| Contact form | `form_start`, `generate_lead`, `form_error` | `form started`, `form submitted`, `form error` | Contact page |
| Language | `language_switch` | `language switched` | Every page |

Before every `dataLayer` push that contains an `ecommerce` object, push `{ ecommerce: null }` to clear the previous one, as [Google recommends](https://developers.google.com/analytics/devguides/collection/ga4/ecommerce?client_type=gtm).

Elements that already send their own event (add to cart, save to wishlist, related products, language switch) add `link_name` and `link_region` (GA4) or `link: { name, region }` (Adobe) to that event instead. The names are built by `src/scripts/link-names.ts`; see the [SDR for developers](/implementation/sdr-developers/).

A link to a file (an address under `/downloads/`, or ending in xlsx, pdf, json, csv or zip) sends `file_download` / `file downloaded` instead of `link_click` / `link clicked`, and a link to another site sends `outbound_click` / `exit link clicked`. Both carry the same link name and region as any named link. For another site, `link_url` has no query string or #anchor. Links to a place on the same page (#anchor) are not tracked.

## 9. How this spec is enforced

- **At build time,** every page's `page.type`, `page.section`, `page.subsection`, `page.name` and `page.language` are checked against the allowed lists in `src/config/analytics.ts`. A page that breaks a rule fails the build.
- **In the browser, outside production,** every push is checked: an event name not listed in section 8, or a forbidden key from section 4, logs a warning in the console.
- **Site-wide,** a test loads every page in both languages and checks that each French page sends the same `page.name` and `content.title` as its English twin.

To add a value or event: add it to the allowed list first, then to this document and the SDR, then use it.

## 10. Change history

| Version | Date | Change |
|---|---|---|
| 1.9 | 2026-12-08 | New section 6.11: the proposed mobile app keys `app.platform`, `app.version`, `app.osVersion`, `app.deviceType` and two proposed events, `push notification opened` and `deep link opened`. Nothing in it is sent by the site |
| 1.8 | 2026-11-29 | News stories gain `content.name` and `content.characterCount`. Video events gain `video_name`, `video_id`, `video_author`, `video_subject`, `video_publish_date` (GA4) and `media.producerName`, `media.author`, `media.subject`, `media.publishDate`, `media.secondsWatched`; `media complete` now carries `media.milestone` 100. New `campaign.trackingCode` from the `cid` address parameter. Promotions and the contact lead are described (section 6.9, 6.10); they were already pushed |
| 1.7 | 2026-11-29 | Link names now come from the wiki too (header, footer, home page, the text of content pages; regions `home` and `body`). Added `file_download` / `file downloaded` and `outbound_click` / `exit link clicked` |
| 1.6 | 2026-11-29 | `page.section` now says which site (`wiki`, `shop`, `media`); new `page.subsection` (on the wiki, the old section); wiki page names start with `wiki:`; new `page.urlClean`. Adobe [props](https://experienceleague.adobe.com/en/docs/analytics/components/dimensions/prop) and eVars renumbered into subject blocks (see the SDR) |
| 1.5 | 2026-11-28 | Added `page_scroll` / `page scrolled` on every page, `previousPage` (previous page percent viewed) and site search |
| 1.4 | 2026-11-24 | Added `link_click` / `link clicked` and the link name fields on existing events |
| 1.3 | 2026-11-02 | Sections renamed (basics, process, implementation, data-quality, case-studies, about) |
| 1.2 | 2026-11-02 | `page.path` is the real address in the page's language; French addresses introduced |
| 1.1 | 2026-10-29 | Added `page.language`, `user.browserLanguage`, `user.languageMatch` and the language switch event |
| 1.0 | 2026-10-29 | First version |
