/*
 * Adobe Web SDK bridge for the analytics lab.
 *
 * Turns this site's adobeDataLayer events into Web SDK sendEvent calls with an
 * XDM payload, the way an Adobe Tags rule would in a real implementation.
 * Every payload is also copied into window.labEdgeLog (shown in the Event log
 * under "Web SDK") just before the SDK sends it.
 *
 * Modes (window.labWebSdkConfig.mode, set from PUBLIC_WEBSDK_MODE):
 *   mock   - the real SDK runs and sends to /ee/* on this site, a stand-in for
 *            Adobe's Edge Network (see src/worker.ts). Requests appear in
 *            DevTools > Network. Nothing goes to Adobe.
 *   cancel - the SDK builds each request, logs it, then cancels it
 *            (onBeforeEventSend returns false). No network calls at all.
 *   live   - real datastream and org IDs; data goes to Adobe.
 *
 * XDM mapping used here. Each commerce hit also names its Analytics event in data.__adobe.analytics.events
 * (Adobe uses that one list and drops XDM-derived events when it is present) and carries a web interaction
 * type, so Adobe counts a link event and not a second page view:
 *   page loaded       -> web.webpagedetails.pageViews
 *   product viewed    -> commerce.productViews       (prodView)
 *   cart add          -> commerce.productListAdds    (scAdd)
 *   cart remove       -> commerce.productListRemovals (scRemove)
 *   cart viewed       -> commerce.productListViews   (scView)
 *   checkout started  -> commerce.checkouts          (scCheckout)
 *   purchase          -> commerce.purchases + commerce.order (purchase)
 *   wishlist add      -> commerce.saveForLaters      (no Analytics event; products blanked for Analytics)
 *   everything else   -> web.webinteraction.linkClicks, named after the event
 */
(function () {
  var cfg = window.labWebSdkConfig;
  if (!cfg || cfg.mode === 'off') return;

  window.labEdgeLog = window.labEdgeLog || [];

  // --- Adobe's base code: queues calls until alloy.min.js has loaded -------
  !function(n,o){o.forEach(function(o){n[o]||((n.__alloyNS=n.__alloyNS||[]).push(o),n[o]=function(){var u=arguments;return new Promise(function(i,l){n.setTimeout(function(){n[o].q.push([i,l,u])})})},n[o].q=[])})}(window,["alloy"]);

  var clone = function (o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } };

  var settings = {
    datastreamId: cfg.datastreamId,
    orgId: cfg.orgId,
    defaultConsent: 'in',
    clickCollectionEnabled: false, // keep the log to the events this site sends
    thirdPartyCookiesEnabled: false,
    onBeforeEventSend: function (content) {
      var willSend = cfg.mode !== 'cancel';
      window.labEdgeLog.push({
        event: ((content.xdm && content.xdm.eventType) || '(event)') +
          (content.xdm && content.xdm.web && content.xdm.web.webInteraction ? ': ' + content.xdm.web.webInteraction.name : ''),
        mode: cfg.mode,
        sent: willSend ? (cfg.mode === 'live' ? 'Adobe Edge' : 'mock edge') : 'cancelled',
        xdm: clone(content.xdm),
        data: clone(content.data),
      });
      if (!willSend) return false;
    },
  };
  if (cfg.mode !== 'live') settings.edgeDomain = location.hostname; // the SDK always calls https://<edgeDomain>/ee/...
  if (cfg.mode === 'live' && cfg.edgeDomain) settings.edgeDomain = cfg.edgeDomain;
  window.alloy('configure', settings).catch(function (err) {
    window.labEdgeLog.push({ event: 'error: configure', error: String(err && err.message || err) });
  });

  // --- Mapping -----------------------------------------------------------------
  var page = function () { return (window.labPage && window.labPage.page) || {}; };
  var webPage = function () {
    var p = page();
    // name (pageName) is English on every version; URL is the real address,
    // in the page's language. Page language is in eVar6. siteSection reaches
    // Adobe Analytics as the built-in "channel" variable (a row in the SDR).
    return { webPageDetails: { name: p.name, URL: location.href, siteSection: p.section } };
  };
  var items = function (e) { return e.productListItems ? clone(e.productListItems) : undefined; };

  var commerceTypes = {
    'product viewed': 'productViews',
    'cart add': 'productListAdds',
    'cart remove': 'productListRemovals',
    'cart viewed': 'productListViews',
    'checkout started': 'checkouts',
    'purchase': 'purchases',
    'wishlist add': 'saveForLaters',
  };
  // The Adobe Analytics event each commerce action counts. It is written into data.__adobe.analytics.events
  // with every other event on the hit, because Adobe uses ONE list: when that field is present, "any events
  // set in the XDM object are overwritten and not sent to Adobe Analytics"
  // (https://experienceleague.adobe.com/en/docs/analytics/implementation/vars/page-vars/events/events-overview).
  // The XDM commerce field stays as well, for a Platform dataset. A wishlist add has no Analytics event.
  var commerceEvents = {
    'product viewed': 'prodView',
    'cart add': 'scAdd',
    'cart remove': 'scRemove',
    'cart viewed': 'scView',
    'checkout started': 'scCheckout',
    'purchase': 'purchase',
  };

  // Adobe Analytics variables, set directly in data.__adobe.analytics (no
  // Adobe-side mapping needed). Values are English whatever the page language.
  // A prop and its eVar share a number where both exist. Numbers are grouped by
  // subject: 1-10 page, 11-20 visitor, 21-30 actions and finding things,
  // 31-40 articles, 41-50 video (see the SDR, src/data/sdr.json).
  //
  // eVars DESCRIBE the context. They're sent on EVERY request (the page view
  // and every interaction), so each hit carries its own context.
  // Intended report suite settings, which are Adobe-side and only documented
  // here: the implementation's definition is kept BROAD and the analyst narrows
  // it in Workspace with attribution models and lookback windows. So:
  //   Never expires, Most recent: eVar1-4, eVar6, eVar9-11 (every-hit context),
  //     the article eVars (31-38), the video eVars (41-49), the campaign variable
  //     and eVar25 internal promotion
  //   Visit: eVar22 link name, eVar23 link location, eVar24 search term
  //   Hit: eVar7/eVar8 previous page, eVar21 interaction
  //   Purchase: eVar26 product list
  // Sent on every hit:
  //   eVar1 page name, eVar2 page type, eVar3 site section (wiki, shop or media),
  //   eVar4 site subsection ("none" when the page has none), eVar6 page language,
  //   eVar9 page URL without decoration (site + path, no query string or #anchor),
  //   eVar10 full page URL (location.href; the page rewrites a ?q= that looks like
  //   personal data to [redacted] before any tag reads it), eVar11 browser language.
  //   eVar5 and eVar12 are blank on purpose. The language match flag
  //   (user.languageMatch) stays in the data layer only: a segment on eVar6 and
  //   eVar11 finds matches and mismatches just as easily.
  //
  // Props COUNT things, on the hit where they happen (props never persist):
  //   page views: prop1 page name, prop2 page type, prop3 site section, prop4 site
  //   subsection ("none" when the page has none), prop9 page URL without decoration. prop10 is
  //   blank on purpose: the full URL is eVar10 only, because a prop holds 100 bytes.
  //   every non-page-view hit: prop21 AND eVar21 interaction, e.g. "cart add",
  //   "purchase", "content clicked"
  //   media events: prop41 video title; prop22 link name, prop23 link location
  //
  // Named links (src/scripts/link-names.ts, region:element:detail) also set
  // matching eVars and a click event, on the hit where the click happens:
  //   prop22 + eVar22 link name, prop23 + eVar23 link location (intended: Visit
  //   expiry, Most recent, so an order later in the visit is credited to the last
  //   named link), event5 named link click (counter)
  // Links to a file ("file downloaded", XDM web interaction type download) and to another site ("exit link
  // clicked", type exit) also set event17 / event18, plus the same link name and location variables.
  // Media teasers still send link.text (the English headline) to prop22 only.
  //
  // Page scroll reach (page scrolled, every page): one counter event per
  // milestone, 25/50/75/100% -> event11/event12/event13/event14.
  //
  // Site search (search performed, wiki/store/news search pages): prop24 + eVar24
  // search term, event9 every search, event10 when nothing was found.
  //
  // Previous page percent viewed (window.labPage.previousPage, page views only):
  //   prop7 + eVar7 previous page name, prop8 + eVar8 its highest percent
  //   viewed. Also in XDM (_markdanalytics.previousPage; "_markdanalytics" stands
  //   for the organisation's tenant ID) so it reaches an AEP dataset and CJA.
  //
  // News story pages (page.section media, page.type article) also send the article context on EVERY hit:
  //   eVar31 title (English headline), eVar32 name (short internal name), eVar33 id (slug), eVar34 author,
  //   eVar35 subject (the story's English news section), eVar36 published date, eVar37 title length
  //   (characters of the English headline, counted here), eVar38 article length (characters of the body
  //   text, counted when the page is built: content.characterCount). The same values go to props
  //   31-38 on the story's page view only. event3 (article read) is sent once, the first time the
  //   article body reaches 75% ("content scrolled", scrollDepth 75).
  //
  // Video events (media start, milestone, pause, seek, complete) send eVar41-49 and prop41-49, prop50 on
  // milestone and complete hits (the milestone reached: 10, 25, 50, 75, 90, and 100 on complete):
  //   41 title (media.name), 42 name (media.producerName), 43 id, 44 author, 45 subject, 46 published date,
  //   47 title length (counted here), 48 length in seconds, 49 length type ("short" under 360 seconds, else "long").
  //   event1 video start (with event15 = video length in seconds, a numeric event), event2 video complete,
  //   event8 = seconds actually played since the last start, milestone, pause or complete (media.secondsWatched,
  //   a numeric event, left out when it is under 1 second).
  //
  // Campaign tracking code: when the landing page address has a valid ?cid= (lowercase letters, digits
  // and hyphens, 100 characters at most; checked in Base.astro), that page view sends it as
  // data.__adobe.analytics.campaign. Other hits do not repeat it.
  // Internal promotions (store home): promotion viewed -> event6; promotion clicked -> event7 and eVar25
  // ("promotion id:promotion name", English). Lead: form submitted (contact form sent) -> event4.
  //
  // Proposed, not sent yet: eVar13/prop13 ECID, eVar14 customer ID (reserved), eVar26 product list
  // (merchandising), event16 consent choice.
  function isStory() {
    var p = page();
    return p.section === 'media' && p.type === 'article' && !!(window.labPage && window.labPage.content && window.labPage.content.id);
  }
  // Article values as [number, value] pairs: the eVar and the prop share the number
  function articlePairs() {
    if (!isStory()) return [];
    var c = window.labPage.content;
    var title = c.title ? String(c.title) : undefined;
    return [
      [31, title], [32, c.name], [33, c.id], [34, c.author], [35, c.section], [36, c.publishDate],
      [37, title !== undefined ? String(title.length) : undefined],
      [38, c.characterCount !== undefined ? String(c.characterCount) : undefined],
    ];
  }
  function articleVars(withProps) {
    var out = {};
    articlePairs().forEach(function (pr) {
      if (pr[1] === undefined || pr[1] === '') return;
      out['eVar' + pr[0]] = pr[1];
      if (withProps) out['prop' + pr[0]] = pr[1];
    });
    return out;
  }
  // Video values as [number, value] pairs (same number for the eVar and the prop, except 50 which is a prop only)
  function videoPairs(m) {
    var len = Number(m.length) > 0 ? Math.round(Number(m.length)) : undefined;
    var title = m.name ? String(m.name) : undefined;
    return [
      [41, title], [42, m.producerName], [43, m.id], [44, m.author], [45, m.subject], [46, m.publishDate],
      [47, title !== undefined ? String(title.length) : undefined],
      [48, len !== undefined ? String(len) : undefined],
      [49, len !== undefined ? (len < 360 ? 'short' : 'long') : undefined],
    ];
  }
  function contextVars() {
    var p = page();
    var u = (window.labPage && window.labPage.user) || {};
    return assign(articleVars(false), {
      eVar1: p.name,                             // e.g. shop:product:tidepool-daypack, wiki:implementation:sdr
      eVar2: p.type,
      eVar3: p.section,                          // wiki, shop or media
      // e.g. implementation, packs. A page with no subsection sends "none": eVar4 never expires, so a hit that
      // sent nothing would keep the previous page's subsection (a cart credited to the last product category seen).
      eVar4: p.subsection || 'none',
      eVar6: p.language,                         // e.g. fr-CA
      eVar9: p.urlClean || (location.origin + location.pathname),
      eVar10: location.href,
      eVar11: u.browserLanguage,                 // e.g. en-US
    });
  }
  function countVars(e) {
    var c = { prop21: e.event, eVar21: e.event };
    var events = [];
    if (commerceEvents[e.event]) events.push(commerceEvents[e.event]);
    if (e.media) {
      videoPairs(e.media).forEach(function (pr) {
        if (pr[1] === undefined || pr[1] === '') return;
        c['eVar' + pr[0]] = pr[1];
        c['prop' + pr[0]] = pr[1];
      });
      if (e.media.milestone !== undefined) c.prop50 = String(e.media.milestone);
      if (e.event === 'media start') {
        events.push('event1');
        if (Number(e.media.length) > 0) events.push('event15=' + Math.round(Number(e.media.length)));
      }
      if (e.event === 'media complete') events.push('event2');
      if (Number(e.media.secondsWatched) >= 1) events.push('event8=' + Math.round(Number(e.media.secondsWatched)));
    }
    var l = e.link || {};
    if (l.name || l.text) c.prop22 = l.name || l.text;
    if (l.name) { c.eVar22 = l.name; events.push('event5'); }
    if (l.region) { c.prop23 = l.region; c.eVar23 = l.region; }
    if (e.event === 'file downloaded') events.push('event17');
    if (e.event === 'exit link clicked') events.push('event18');
    if (e.event === 'content scrolled' && e.content && e.content.scrollDepth === 75 && isStory()) events.push('event3');
    if (e.event === 'promotion viewed') events.push('event6');
    if (e.event === 'promotion clicked') {
      events.push('event7');
      var pr = e.promotion || {};
      if (pr.id && pr.name) c.eVar25 = pr.id + ':' + pr.name;
    }
    if (e.event === 'form submitted') events.push('event4');
    if (e.event === 'page scrolled' && e.scroll) {
      var scrollEvent = { 25: 'event11', 50: 'event12', 75: 'event13', 100: 'event14' }[e.scroll.depth];
      if (scrollEvent) events.push(scrollEvent);
    }
    if (e.event === 'search performed' && e.search) {
      c.prop24 = e.search.term; c.eVar24 = e.search.term;
      events.push('event9');
      if (e.search.results === 0) events.push('event10');
    }
    if (events.length) c.events = events.join(',');
    // Products with no event: Adobe would count a Product View ("If this variable is set in a hit without
    // the events variable, the Product Views metric increments by 1",
    // https://experienceleague.adobe.com/en/docs/analytics/implementation/vars/page-vars/products).
    // A list shown, a checkout step or a wishlist add is not a product view, so the products variable is
    // blanked for Analytics on those hits (an empty string in a data object field blanks the variable,
    // https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/data-var-mapping).
    // The XDM productListItems are still sent, for a Platform dataset.
    else if (e.productListItems && e.productListItems.length) c.products = '';
    return c;
  }
  var assign = function (a, b) { for (var k in b) if (b[k] !== undefined) a[k] = b[k]; return a; };

  function toXdm(e) {
    var name = e.event;
    var xdm, data = { lab: clone(e) };
    delete data.lab.event;

    if (name === 'page loaded') {
      var wp = webPage();
      wp.webPageDetails.pageViews = { value: 1 };
      xdm = { eventType: 'web.webpagedetails.pageViews', web: wp };
      var pg = page();
      var view = assign({ prop1: pg.name, prop2: pg.type, prop3: pg.section, prop4: pg.subsection || 'none', prop9: pg.urlClean || (location.origin + location.pathname) }, articleVars(true));
      var cmp = window.labPage && window.labPage.campaign;
      if (cmp && cmp.trackingCode) view.campaign = cmp.trackingCode;
      var prev = window.labPage && window.labPage.previousPage;
      if (prev && prev.name) {
        var pct = String(prev.percentViewed);
        assign(view, { prop7: prev.name, eVar7: prev.name, prop8: pct, eVar8: pct });
        xdm._markdanalytics = { previousPage: clone(prev) };
      }
      data.__adobe = { analytics: assign(contextVars(), view) };
      return { xdm: xdm, data: data };
    }

    if (commerceTypes[name]) {
      var key = commerceTypes[name];
      var commerce = {};
      commerce[key] = { value: 1 };
      if (name === 'purchase' && e.commerce) {
        commerce.order = clone(e.commerce.order);
        if (e.commerce.shipping) commerce.shipping = clone(e.commerce.shipping);
      }
      // A commerce action is its own hit, after the page view. It carries an interaction type so that Adobe
      // Analytics counts it as a link event and not as a second page view: a payload with a page name or URL
      // and no web interaction type is a page view
      // (https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/hit-types).
      xdm = { eventType: 'commerce.' + key, web: Object.assign(webPage(), { webInteraction: { name: name, type: 'other' } }), commerce: commerce };
      if (items(e)) xdm.productListItems = items(e);
      data.__adobe = { analytics: assign(contextVars(), countVars(e)) };
      return { xdm: xdm, data: data };
    }

    // Everything else is a non-page-view interaction (Analytics link call). The interaction type says
    // what kind of link it was: download (a file), exit (another site) or other.
    var interactionType = name === 'file downloaded' ? 'download' : name === 'exit link clicked' ? 'exit' : 'other';
    xdm = {
      eventType: 'web.webinteraction.linkClicks',
      web: Object.assign(webPage(), {
        webInteraction: { name: name, type: interactionType, linkClicks: { value: 1 } },
      }),
    };
    if (interactionType !== 'other' && e.link && e.link.url) xdm.web.webInteraction.URL = e.link.url;
    if (items(e)) xdm.productListItems = items(e);
    data.__adobe = { analytics: assign(contextVars(), countVars(e)) };
    return { xdm: xdm, data: data };
  }

  window.labWebSdk = function (e) {
    if (!e || !e.event) return;
    var payload = toXdm(e);
    // Every event except the page view is sent with documentUnloading: true. A click that leaves the
    // page (a menu link, the language switch, an outbound link) would otherwise cancel its own request
    // as the page unloads; with this flag the Web SDK uses navigator.sendBeacon, which the browser
    // finishes after the page is gone. Page views stay as they were (the page is not unloading).
    if (e.event !== 'page loaded') payload.documentUnloading = true;
    var sent = window.alloy('sendEvent', payload).catch(function (err) {
      window.labEdgeLog.push({ event: 'error: ' + e.event, error: String(err && err.message || err) });
    });
    if (e.event !== 'page loaded') window.labPendingHit = { at: Date.now(), done: sent };
    return sent;
  };

  // A plain click on a link that opens in this tab starts the navigation at once,
  // and the page can be gone before the Web SDK has even built the request for the
  // click's own hit. documentUnloading alone does not close that gap. So: if this
  // click produced a hit, hold the navigation until the SDK has handed the request
  // to the browser, or 400 ms at most, then go. Anything else is left alone: new
  // tab or window, modifier keys, downloads, other sites, same-page anchors, and
  // clicks that another script already handled with preventDefault.
  var HOLD_MS = 400;
  // On window, not document: the page's own click handlers (which push the hit) are
  // on document, and a window listener runs after all of them.
  window.addEventListener('click', function (ev) {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var a = ev.target && ev.target.closest && ev.target.closest('a[href]');
    var target = a && a.getAttribute('target'); // an SVG anchor's .target and .href are objects, so read the attributes
    if (!a || (target && target !== '_self') || a.hasAttribute('download')) return;
    var url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    if (!/^https?:$/.test(url.protocol) || url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    var hit = window.labPendingHit;
    if (!hit || Date.now() - hit.at > 50) return; // this click produced no hit
    ev.preventDefault();
    var went = false;
    var go = function () { if (!went) { went = true; location.assign(url.href); } };
    var timer = setTimeout(go, HOLD_MS);
    hit.done.then(function () { clearTimeout(timer); go(); }, go);
  });

  // Load the SDK itself (self-hosted copy of Adobe's alloy.min.js)
  var s = document.createElement('script');
  s.src = cfg.src;
  s.async = true;
  document.head.appendChild(s);
})();
