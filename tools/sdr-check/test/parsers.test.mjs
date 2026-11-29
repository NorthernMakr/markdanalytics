import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyRequest, parseEdge, parseAppMeasurement, parseGa4, parseRequest } from '../lib/parsers.mjs';

test('classifyRequest recognises the three hit types and ignores the rest', () => {
  assert.equal(classifyRequest('https://edge.adobedc.net/ee/v1/interact?configId=x'), 'adobe-websdk');
  assert.equal(classifyRequest('https://example.com/ee/or2/v1/collect'), 'adobe-websdk');
  assert.equal(classifyRequest('https://example.sc.omtrdc.net/b/ss/rsid/1/JS-2.22/s123'), 'adobe-appmeasurement');
  assert.equal(classifyRequest('https://www.google-analytics.com/g/collect?v=2'), 'ga4');
  assert.equal(classifyRequest('https://example.com/ee/v1/other'), null);
  assert.equal(classifyRequest('https://example.com/app.js'), null);
  assert.equal(classifyRequest('not a url'), null);
});

const edgeBody = JSON.stringify({ events: [
  { xdm: { eventType: 'web.webpagedetails.pageViews', web: { webPageDetails: { name: 'wiki:home', URL: 'https://x.test/', siteSection: 'wiki', pageViews: { value: 1 } } } },
    data: { __adobe: { analytics: { eVar1: 'wiki:home', prop1: 'wiki:home', eVar9: 'https://x.test/' } } } },
  { xdm: { eventType: 'commerce.productListAdds', web: { webPageDetails: { name: 'shop:p' } }, commerce: { productListAdds: { value: 1 } }, productListItems: [{ SKU: 'A' }] },
    data: { __adobe: { analytics: { prop21: 'cart add', events: 'event5,event9=2' } } } },
  { xdm: { eventType: 'web.webinteraction.linkClicks', web: { webInteraction: { name: 'link clicked', type: 'other' } },
    _experience: { analytics: { customDimensions: { eVars: { eVar5: 'v' }, props: { prop5: 'p' } }, event1to100: { event7: { value: 1 } } } } } },
] });

test('parseEdge reads Analytics variables, XDM page name, commerce events and products', () => {
  const hits = parseEdge(edgeBody, 'https://x.test/');
  assert.equal(hits.length, 3);
  assert.equal(hits[0].kind, 'page-view');
  assert.equal(hits[0].variables.pageName, 'wiki:home');
  assert.equal(hits[0].variables.eVar1, 'wiki:home');
  assert.equal(hits[0].variables.channel, 'wiki');
  assert.equal(hits[1].kind, 'interaction');
  assert.deepEqual(hits[1].events.sort(), ['event5', 'event9', 'scAdd']);
  assert.ok(hits[1].variables.products);
  assert.equal(hits[2].eventName, 'link clicked');
  assert.equal(hits[2].variables.eVar5, 'v');
  assert.equal(hits[2].variables.prop5, 'p');
  assert.deepEqual(hits[2].events, ['event7']);
});

test('parseEdge returns nothing for a body that is not JSON', () => {
  assert.deepEqual(parseEdge('nope'), []);
});

test('parseAppMeasurement maps v, c, events, pe and g', () => {
  const url = 'https://x.sc.omtrdc.net/b/ss/rs/1/JS-2.22/s1?pageName=home&v1=a&c2=b&events=event1%2Cevent2%3Dx&g=https%3A%2F%2Fx.test%2F&v0=cmp&ch=sec';
  const [h] = parseAppMeasurement(url, '');
  assert.equal(h.kind, 'page-view');
  assert.deepEqual(h.variables, { pageName: 'home', eVar1: 'a', prop2: 'b', pageURL: 'https://x.test/', campaign: 'cmp', channel: 'sec' });
  assert.deepEqual(h.events, ['event1', 'event2']);
  const [l] = parseAppMeasurement('https://x.sc.omtrdc.net/b/ss/rs/1/JS-2.22/s1', 'pe=lnk_o&pev2=Buy&v3=z&c4=y');
  assert.equal(l.kind, 'interaction');
  assert.equal(l.eventName, 'Buy');
  assert.equal(l.variables.eVar3, 'z');
  assert.equal(l.variables.prop4, 'y');
});

test('parseGa4 splits batched bodies and reads ep/epn parameters', () => {
  const url = 'https://www.google-analytics.com/g/collect?v=2&tid=G-X&dl=https%3A%2F%2Fx.test%2Fa&dt=Title&en=page_view&ep.page_name=wiki%3Aa';
  const body = 'en=scroll&epn.percent_scrolled=90\nen=select_item&ep.item_list_name=Packs&up.plan=free';
  const hits = parseGa4(url, body);
  assert.equal(hits.length, 2);
  assert.equal(hits[0].eventName, 'scroll');
  assert.equal(hits[0].kind, 'interaction');
  assert.equal(hits[0].variables.percent_scrolled, '90');
  assert.equal(hits[0].variables.page_name, 'wiki:a');
  assert.equal(hits[1].variables.item_list_name, 'Packs');
  assert.equal(hits[1].variables['user_property.plan'], 'free');
  const [pv] = parseGa4(url, '');
  assert.equal(pv.kind, 'page-view');
  assert.equal(pv.variables.page_location, 'https://x.test/a');
  assert.equal(pv.variables.page_title, 'Title');
});

test('parseRequest dispatches by URL', () => {
  assert.equal(parseRequest({ url: 'https://x.test/ee/v1/interact', postData: edgeBody }).length, 3);
  assert.equal(parseRequest({ url: 'https://x.test/other', postData: '' }).length, 0);
});
