// Pure parsers: one network request in, a list of hits out. No browser needed, so they can be unit tested.
// A hit has this shape:
//   { tool: 'adobe-websdk' | 'adobe-appmeasurement' | 'ga4',
//     kind: 'page-view' | 'interaction',
//     eventName, variables: { name: 'value' }, events: ['event5', 'prodView'], pageUrl }

// Standard XDM commerce field -> Adobe Analytics event (same mapping the Web SDK / Edge applies).
export const COMMERCE_EVENTS = {
  productViews: 'prodView', productListAdds: 'scAdd', productListRemovals: 'scRemove', productListViews: 'scView',
  checkouts: 'scCheckout', purchases: 'purchase', productListOpens: 'scOpen',
};

export function classifyRequest(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const p = u.pathname;
  if (p.includes('/ee/') && (p.includes('/interact') || p.includes('/collect'))) return 'adobe-websdk';
  if (p.includes('/b/ss/')) return 'adobe-appmeasurement';
  if (p.endsWith('/g/collect') || p.includes('/g/collect')) return 'ga4';
  return null;
}

const str = (v) => (v === undefined || v === null ? undefined : typeof v === 'object' ? JSON.stringify(v) : String(v));

function addEvents(set, text) {
  for (const part of String(text || '').split(',')) {
    const name = part.trim().split(/[=:]/)[0].trim();
    if (name) set.add(name);
  }
}

// ---- Adobe Web SDK / Edge Network -----------------------------------------
export function parseEdge(body, pageUrl) {
  let json;
  try { json = typeof body === 'string' ? JSON.parse(body) : body; } catch { return []; }
  const hits = [];
  for (const ev of (json && json.events) || []) {
    const xdm = ev.xdm || {};
    const an = (ev.data && ev.data.__adobe && ev.data.__adobe.analytics) || {};
    const variables = {};
    const events = new Set();
    const wp = (xdm.web && xdm.web.webPageDetails) || {};
    if (wp.name) variables.pageName = String(wp.name);
    if (wp.siteSection) variables.channel = String(wp.siteSection);
    if (wp.URL) variables.pageURL = String(wp.URL);
    if (xdm.commerce) for (const k of Object.keys(xdm.commerce)) if (COMMERCE_EVENTS[k]) events.add(COMMERCE_EVENTS[k]);
    if (Array.isArray(xdm.productListItems) && xdm.productListItems.length) variables.products = String(xdm.productListItems.length) + ' item(s)';
    const cd = xdm._experience && xdm._experience.analytics && xdm._experience.analytics.customDimensions;
    if (cd) {
      for (const [k, v] of Object.entries(cd.eVars || {})) variables[k.replace(/^evar/i, 'eVar')] = str(v);
      for (const [k, v] of Object.entries(cd.props || {})) variables[k.replace(/^prop/i, 'prop')] = str(v);
    }
    const e100 = xdm._experience && xdm._experience.analytics && xdm._experience.analytics.event1to100;
    if (e100) for (const k of Object.keys(e100)) events.add(k);
    for (const [k, v] of Object.entries(an)) {
      if (k === 'events') addEvents(events, v);
      else variables[k] = str(v);
    }
    const isView = xdm.eventType === 'web.webpagedetails.pageViews' || !!(wp.pageViews && wp.pageViews.value);
    const wi = xdm.web && xdm.web.webInteraction;
    hits.push({
      tool: 'adobe-websdk', kind: isView ? 'page-view' : 'interaction',
      eventName: (wi && wi.name) || (isView ? 'page view' : xdm.eventType || 'event'),
      eventType: xdm.eventType, variables, events: [...events], pageUrl: pageUrl || wp.URL,
    });
  }
  return hits;
}

// ---- Adobe AppMeasurement (/b/ss/) -------------------------------------------
export function parseAppMeasurement(url, postData, pageUrl) {
  const u = new URL(url);
  const params = new URLSearchParams(u.search);
  if (postData) for (const [k, v] of new URLSearchParams(postData)) params.set(k, v);
  const variables = {};
  const events = new Set();
  for (const [k, v] of params) {
    let m;
    if (k === 'pageName') variables.pageName = v;
    else if ((m = /^v(\d+)$/.exec(k))) variables[m[1] === '0' ? 'campaign' : `eVar${m[1]}`] = v;
    else if ((m = /^c(\d+)$/.exec(k))) variables[`prop${m[1]}`] = v;
    else if (k === 'events') addEvents(events, v);
    else if (k === 'products') variables.products = v;
    else if (k === 'ch') variables.channel = v;
    else if (k === 'g') variables.pageURL = v;
  }
  const isLink = params.has('pe');
  return [{
    tool: 'adobe-appmeasurement', kind: isLink ? 'interaction' : 'page-view',
    eventName: isLink ? params.get('pev2') || params.get('pe') : 'page view',
    variables, events: [...events], pageUrl: pageUrl || params.get('g') || undefined,
  }];
}

// ---- GA4 (/g/collect) -------------------------------------------------------------
export function parseGa4(url, postData, pageUrl) {
  const u = new URL(url);
  const common = new URLSearchParams(u.search);
  const lines = postData && postData.trim() ? postData.trim().split(/\r?\n/) : [''];
  const hits = [];
  for (const line of lines) {
    const p = new URLSearchParams(common);
    if (line) for (const [k, v] of new URLSearchParams(line)) p.set(k, v);
    const variables = {};
    for (const [k, v] of p) {
      let m;
      if ((m = /^(?:ep|epn)\.(.+)$/.exec(k))) variables[m[1]] = v;
      else if ((m = /^(?:up|upn)\.(.+)$/.exec(k))) variables[`user_property.${m[1]}`] = v;
      else if (k === 'uid') variables.user_id = v;
      else if (k === 'dl') variables.page_location = v;
      else if (k === 'dt') variables.page_title = v;
      else if (k === 'dr') variables.page_referrer = v;
    }
    const en = p.get('en') || '(none)';
    hits.push({ tool: 'ga4', kind: en === 'page_view' ? 'page-view' : 'interaction', eventName: en, variables, events: [], pageUrl: pageUrl || p.get('dl') || undefined });
  }
  return hits;
}

export function parseRequest({ url, postData, pageUrl }) {
  const tool = classifyRequest(url);
  if (tool === 'adobe-websdk') return parseEdge(postData, pageUrl);
  if (tool === 'adobe-appmeasurement') return parseAppMeasurement(url, postData, pageUrl);
  if (tool === 'ga4') return parseGa4(url, postData, pageUrl);
  return [];
}
