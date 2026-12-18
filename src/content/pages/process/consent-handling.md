---
title: "Consent Handling: What the Tags Do Before and After a Visitor Chooses"
description: "The mechanics of consent in an analytics implementation: one stored choice, a default set before any tag loads, and what the Adobe Web SDK and Google tags each do when a visitor accepts, declines or hasn't chosen yet. Plus what this site does today."
pubDate: 2026-11-15
updatedDate: 2026-11-29
category: Analytics practice
tags: [consent, privacy, Web SDK, consent mode, Google Tag Manager, GA4, QA]
platform: Both
order: 3
---

**Consent is a tag behaviour, not a banner.** The banner only collects an answer. The implementation is what each tag does with that answer, and what it does before there is one. This page covers those mechanics for the Adobe Web SDK and Google tags. It's the last step of stream 2 on the [implementation map](/process/implementation-map/).

<div class="panel info">

I'm an analytics practitioner, not a lawyer. Which consent rule applies to a site is a decision for whoever is accountable for privacy, with legal advice. This page starts from that decision and shows how to build it. The decision for this site is in [the rule this site will follow](#the-rule-this-site-will-follow); the mechanics after it work for any rule.

</div>

## The design on one screen

| Moment | Adobe Web SDK | Google tags (consent mode) |
|---|---|---|
| Before the visitor chooses | `defaultConsent` decides: `in` sends, `pending` holds events, `out` discards them | The default consent state decides, set before any tag loads |
| Visitor accepts | `setConsent` with `general: "in"` | Consent update to `granted` |
| Visitor declines | `setConsent` with `general: "out"` | Consent stays, or is updated to, `denied` |
| Visitor comes back | Call `setConsent` again on every page | Send the update as early as possible on every page |

Both tools follow the same two-step pattern: a default for the unknown visitor, then an update once the visitor has answered.

## Decide the rule first

The tags can do whatever the organisation decides. The decision itself comes from privacy law and policy, so it belongs in the governance and privacy register described on the [Process page](/process/#the-document-set), not in the tag manager.

For Canadian federal law, the Office of the Privacy Commissioner's guidance gives the questions to answer. Consent has to be meaningful, which means people understand what is collected, who it's shared with, for what purposes, and the risk of harm. Any collection that isn't necessary to provide the service needs a clear and easily accessible choice.

Express consent is generally required when the information is sensitive, when the collection is outside what a person would reasonably expect, or when it creates a meaningful risk of significant harm. People must be able to withdraw consent ([OPC: guidelines for obtaining meaningful consent](https://www.priv.gc.ca/en/privacy-topics/collecting-personal-information/consent/gl_omc_201805/)).

Provincial and foreign laws can add requirements, so the register should record the rule for each place the site operates. The output the implementation needs is small: for each purpose (analytics, advertising), is the default before a choice **collect**, **hold** or **don't collect**?

## The rule this site will follow

<div class="panel warn">

**Designed, not built.** There is no consent banner yet. This section is the rule the banner will be built to. [What this site does today](#what-this-site-does-today) says what happens now.

</div>

### Three categories

Consent tools (e.g. OneTrust) sort a site's tags into categories that a visitor can accept or decline. This site uses three.

| Category | What it covers | Can the visitor decline it? |
|---|---|---|
| Mandatory (strictly necessary) | What the site needs to work, including a customer ID on the site itself once visitors can sign in | No |
| Analytics | Adobe Analytics through the Web SDK, GA4, the ECID, and the copy of a customer ID sent to those tools | Yes |
| Marketing | Advertising and personalisation tags | Yes |

### What loads

- **The visitor declines analytics and marketing:** neither Adobe Tags (Launch) nor Google Tag Manager (GTM) is loaded.
- **The visitor accepts analytics only:** the tag managers load, and only the analytics tags fire.
- **The visitor accepts both:** everything fires.

Because the tag managers may never load, the banner can't live inside one. It lives in the page's own code, which keeps the one stored choice and decides whether to load the tag managers at all.

### Before a visitor chooses

What happens before a choice depends on where the visitor is and on the category.

| Visitor's location | Analytics before a choice | Marketing before a choice |
|---|---|---|
| Quebec, EU, elsewhere or unknown | Off until accepted | Off until accepted |
| Rest of Canada, United States | On until declined | On until declined |
| United Kingdom | On until declined | Off until accepted |

- **The location comes from the hosting platform.** Cloudflare, which hosts this site, provides the visitor's region to the site with each request. Nothing is asked of the visitor.
- **This is the site owner's policy choice, not legal advice.** Whether a rule satisfies the law that applies to a visitor is for whoever is accountable for privacy to decide, with legal advice. The rows can change without changing the mechanics below.
- **Where the answer is unknown, the strictest row applies,** so a visitor whose location can't be read is treated as opt-in.

### Global Privacy Control

A Global Privacy Control (GPC) signal is a browser setting that tells every site the visitor does not want their data sold or shared ([globalprivacycontrol.org](https://globalprivacycontrol.org/)). This site treats it as a decline of the **marketing** category, everywhere.

- **Marketing is off for a visitor whose browser sends the signal,** wherever they are. For marketing, the location table does not apply to them.
- **For marketing, it also overrides the banner.** While the signal is on, an Accept on the banner does not switch marketing on. The banner tells the visitor that marketing is off because their browser asked for that.
- **Analytics is not affected.** GPC is about the sale and sharing of personal data, which is what the marketing category covers. Analytics follows the location table and the visitor's choice on the banner, with or without the signal.
- **The mandatory category is unaffected.** The site still works.
- **It is honoured everywhere, not only where a law requires it.** Its legal force comes from some US state laws, California's among them; no Canadian law I know of requires it. Honouring it in every region keeps one rule.
- **Not every browser can send it.** Safari, for one, does not support GPC at the time of writing (the browser table on the MDN page below lists who does). A missing signal is not consent: those visitors get the location table and the banner, like anyone else.
- **How to test it:** with the signal on, `navigator.globalPrivacyControl` is `true` in the browser and each request carries a `Sec-GPC: 1` header ([MDN: globalPrivacyControl](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/globalPrivacyControl)). Load a page with the signal on and confirm that no marketing tag fires while analytics behaves as the table says; repeat with it off.

### The consent choice event

The page name is recorded where a visitor accepts or declines, so analysts can see which pages draw declines.

- **A decline is sent as one analytics event with that page's page view,** and then tracking stops for later events and pages.
- **That is only possible where tracking was on before the choice.** In the opt-in regions of the table nothing is loaded before the visitor accepts, so a visitor who declines there can't be counted.
- The event is proposed as [`event16`](/implementation/sdr/#event16) ("Consent choice") on the [SDR](/implementation/sdr/). It isn't sent yet.

### Identifiers

- **The ECID is in the analytics category.** A visitor who declines analytics before any tag manager has loaded never gets one. Where tracking is on until declined, an ECID can exist from the first page; after a decline, nothing more is sent, which means the tags are blocked, as described below.
- **A customer ID is mandatory on the site itself,** and its copy into the analytics tools belongs to the analytics category. It is sent to the tools only while analytics is on.
- Neither may be joined to identifying data inside the analytics tools ([BR-10](/implementation/business-requirements/)).

### How this fits the two tools

- **Adobe Web SDK.** Where analytics is on until declined, the SDK starts with `defaultConsent: "in"` and the banner calls `setConsent` with `out` on a decline. Where analytics is off until accepted, the SDK isn't loaded until the visitor accepts.
- **Google tags.** The rule is that nothing more is sent after a decline. What that takes depends on when the visitor declines:
  - **Declined before anything loaded** (the regions where analytics is off until accepted). The tags never load, so nothing is sent. This is Google's basic consent mode.
  - **Declined after the tags loaded** (the regions where analytics is on until declined). The one consent choice event is sent, and then the tags must be blocked from firing, for the rest of that page and on every later page. Updating the consent state is not enough: Google says that with consent denied, a tag that is already running can still send measurements without cookies ([Google: consent mode](https://developers.google.com/tag-platform/security/concepts/consent-mode)).
  - **This is a design that still has to be proven.** The test is to watch the network before the choice, after it, and on the next page.

  The mechanics below say what each setting does.

## Adobe Web SDK

The Web SDK has one setting for the unknown visitor and one command for the visitor's answer.

**`defaultConsent`** is set when the SDK is configured, and takes three values ([Adobe: defaultConsent](https://experienceleague.adobe.com/en/docs/experience-platform/collection/js/commands/configure/defaultconsent)):

| Value | Before the visitor chooses |
|---|---|
| `in` | Data collection operates normally until the visitor opts out |
| `pending` | Events are held in the browser until the visitor opts in |
| `out` | Events are discarded until the visitor opts in |

**`setConsent`** tells the SDK the visitor's answer ([Adobe: setConsent](https://experienceleague.adobe.com/en/docs/experience-platform/collection/js/commands/setconsent)):

```js
alloy("configure", { datastreamId: "…", orgId: "…", defaultConsent: "pending" });

// When the visitor accepts (use "out" when they decline):
alloy("setConsent", {
  consent: [{ standard: "Adobe", version: "1.0", value: { general: "in" } }]
});
```

Three details matter in practice:

- **The SDK can't tell you the stored choice.** It offers no way to retrieve consent, so Adobe suggests calling `setConsent` on every page load to keep it in step with your banner. It only makes a server call when the choice changes (same setConsent page).
- **`in` plus a banner collects before the answer.** With `defaultConsent: "in"`, an ECID is generated and at least one request is sent before a visitor can decline. If consent is required first, Adobe's guidance is to use `pending` ([Adobe: consent and identity in data collection](https://experienceleague.adobe.com/en/docs/experience-platform/collection/identity/consent)).
- **In Adobe Tags it's a setting, not code.** The Web SDK extension has a consent section where default consent is set to Out or Pending ([Adobe: set up consent with the Web SDK](https://experienceleague.adobe.com/en/docs/platform-learn/implement-web-sdk/consent-management/setup-consent)).

## Google tags

Google's version is consent mode. It has the same two steps: set a default consent state before the visitor grants consent, then update it when they interact with the banner ([Google: set up consent mode on websites](https://developers.google.com/tag-platform/security/guides/consent)). The example below is page-level (gtag.js). Inside Google Tag Manager, the consent state is set with a consent template on the Consent Initialization trigger (same Google page).

```js
window.dataLayer = window.dataLayer || [];
function gtag(){ dataLayer.push(arguments); }

// Before the Google Tag Manager snippet:
gtag("consent", "default", {
  ad_storage: "denied", ad_user_data: "denied",
  ad_personalization: "denied", analytics_storage: "denied"
});

// When the visitor accepts analytics:
gtag("consent", "update", { analytics_storage: "granted" });
```

- **Order is everything.** In the page-level example, the default has to run before the tag manager loads. Google's own example warns that if the consent code is called out of order, the defaults won't work (same Google page).
- **Four consent types cover measurement and ads.** `analytics_storage` is the one GA4 depends on: when it's denied, Google Analytics won't read or write first-party analytics cookies ([Google: consent mode overview](https://developers.google.com/tag-platform/security/concepts/consent-mode)).
- **Basic or advanced is a policy choice.** In basic consent mode, Google tags don't load until the visitor interacts with the banner, and nothing is sent before consent. In advanced consent mode, tags load with the defaults, and while consent is denied they send measurements without cookies (same overview page). The register should say which one the organisation has chosen, because "nothing is sent" and "cookieless measurements are sent" are different promises to a visitor. For this site, the rule above corresponds to basic mode on a decline.

## Rules for the implementation

These are the standards I'd write into the data layer specification and the tag manager.

1. **One stored choice feeds every tool.** The banner writes one record of the visitor's answer. Adobe and Google both read from it. Two tools must never disagree about the same visitor.
2. **Defaults load first.** The load order becomes: consent defaults, then the data layer, then the tag managers. This site's [load order](/implementation/data-layer-specification/#3-load-order) would gain a step at the front.
3. **Declining is as easy as accepting,** and a visitor can change their answer later from a link on every page.
4. **The choice is not personal data in the data layer.** Record the consent state per purpose (`granted` or `denied`), never anything that identifies the visitor.
5. **Consent states are test cases.** Every release is checked in each state below.

## What QA checks

| State | Adobe Web SDK should | Google tags should |
|---|---|---|
| No choice yet | Send nothing if the default is `pending` or `out` | Send nothing (basic), or cookieless measurements only (advanced) |
| Accepted | Send any held events, then collect normally | Send full measurement data and write cookies |
| Declined | Send no events | Not read or write analytics cookies |
| Changed from accept to decline | Stop collecting from that moment | Receive an update to `denied` |
| Returning visitor | Behave as the stored choice says, with no banner | Same |

For Google, Tag Assistant shows the default and the update as consent events, and whether each parameter was set ([Google: troubleshoot consent mode](https://developers.google.com/tag-platform/security/guides/consent-debugging)). For Adobe, the browser's network panel shows whether a request left the page. "Consent declined" is already on this site's list of [QA edge cases](/process/#qa-standards).

## What this site does today

<div class="panel warn">

**This site doesn't have a consent banner yet, and it should.** The design above is what it will be built to, and none of the rule in the previous section is built. Until then, this is exactly what happens.

</div>

| Tool | Today | What the design changes |
|---|---|---|
| Adobe Web SDK | Configured with `defaultConsent: "in"` for every visitor. Requests go to a stand-in Edge Network on this domain and never reach Adobe. The SDK's identity cookie holds a made-up ID | `in` until declined or not loaded until accepted, by the visitor's location, and `setConsent` from the banner |
| Google Tag Manager and GA4 | The container loads on every page for every visitor, with no consent defaults set, and sends to a real GA4 property | Loaded or not by the visitor's location and choice, consent defaults before the container, and an update from the banner |
| Data layers | Nothing that directly identifies a person in any field, enforced at build time | Unchanged, plus a consent state per purpose |
| Location, Global Privacy Control, the consent choice event | None of it exists. Every visitor is treated alike | The rule above |

So the Adobe side collects nothing real, but the Google side does, without asking first. That gap is why this page is marked "partly built" on the map: the standard is written, and the build is next.
