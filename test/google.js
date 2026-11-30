// Checks the Google data source against a stand-in reply. Run with: node test/google.js
process.env.GOOGLE_MAPS_API_KEY = 'test';
const assert = require('assert');
const google = require('../lib/sources/google');
const { statusAt } = require('../lib/hours');
const recommend = require('../api/recommend');

function call(handler, body) {
  return new Promise((resolve) => {
    const res = { code: 200, status(c) { this.code = c; return this; }, json(o) { resolve({ code: this.code, body: o }); } };
    handler({ method: 'POST', body }, res);
  });
}
const P = (day, h, m) => ({ day, hour: h, minute: m });
const place = (id, name, lat, lon, periods, extra = {}) => ({
  id, displayName: { text: name }, shortFormattedAddress: '1 Main St, Cambridge', location: { latitude: lat, longitude: lon },
  primaryTypeDisplayName: { text: 'Thai restaurant' }, businessStatus: 'OPERATIONAL', googleMapsUri: `https://maps.google.com/?cid=${id}`,
  regularOpeningHours: periods ? { periods } : undefined, ...extra,
});

(async () => {
  // Opening hours: Google counts Sunday as day 0; a Friday sitting that ends 1 am Saturday.
  const h = google.toHours({ periods: [{ open: P(5, 17, 0), close: P(6, 1, 0) }, { open: P(1, 11, 30), close: P(1, 14, 0) }, { open: P(1, 17, 0), close: P(1, 22, 0) }] });
  assert.deepEqual(h.fri, ['17:00-01:00']);
  assert.deepEqual(h.mon, ['11:30-14:00', '17:00-22:00']);
  assert.deepEqual(h.sun, [], 'a day with no periods is closed');
  assert.equal(statusAt(h, 5, 30).state, 'open', 'half past midnight on Saturday is still Friday night');
  assert.equal(google.toHours(undefined).mon, null, 'no hours from Google means not stated');
  assert.deepEqual(google.toHours({ periods: [{ open: P(0, 0, 0) }] }).wed, ['00:00-00:00'], 'always open');
  assert.equal(statusAt(google.toHours({ periods: [{ open: P(0, 0, 0) }] }), 2, 200).state, 'open');

  const r = google.toRestaurant(place('abc', 'Thai Spot', 42.36, -71.08, null, { priceRange: { startPrice: { units: '20' }, endPrice: { units: '30' } }, photos: [{ name: 'places/abc/photos/xyz', authorAttributions: [{ displayName: 'A Person' }] }] }));
  assert.equal(r.cuisine, 'Thai'); assert.equal(r.mains_from, 20); assert.equal(r.price_kind, 'person');
  assert.equal(r.photo, '/api/photo?name=places%2Fabc%2Fphotos%2Fxyz'); assert.equal(r.photo_credit, 'A Person');
  assert.equal(google.queryText({ cuisines: ['Thai'], keywords: ['pad thai'] }), 'pad thai Thai restaurant');
  assert.equal(google.queryText({ cuisines: [], keywords: [] }), 'restaurant');
  assert.equal(await google.photoUri('places/abc/photos/xyz/../../secret', 400), null, 'odd photo names are refused');

  // A full search on live data: closed, far, permanently closed and hours-unknown places never appear.
  const open = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ open: P(d, 11, 0), close: P(d, 23, 0) }));
  const lunchOnly = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ open: P(d, 11, 0), close: P(d, 15, 0) }));
  const places = [
    place('near-open', 'Near Open', 42.3615, -71.0850, open),
    place('near-closed', 'Lunch Only', 42.3612, -71.0845, lunchOnly),
    place('far-open', 'Far Away', 42.45, -71.30, open),
    place('gone', 'Shut Down', 42.3611, -71.0846, open, { businessStatus: 'CLOSED_PERMANENTLY' }),
    place('no-hours', 'No Hours', 42.3613, -71.0847, null),
  ];
  let sent = null;
  global.fetch = async (url, opts) => { sent = { url, opts }; return { ok: true, status: 200, json: async () => ({ places }) }; };
  const body = { ask: 'Thai food', day: 3, minutes: 19 * 60, lat: 42.3609, lon: -71.0842, party: 2 };
  let out = await call(recommend, body);
  assert.equal(out.body.source, 'google');
  assert.deepEqual(out.body.results.map((x) => x.id), ['near-open']);
  assert.equal(out.body.results[0].price_text, 'Prices not listed');
  assert.ok(String(sent.opts.headers['X-Goog-FieldMask']).includes('places.regularOpeningHours.periods'));
  assert.equal(JSON.parse(sent.opts.body).textQuery, 'Thai food', "the search uses the person's own words");
  assert.equal(out.body.counts.search_used, 'own words');
  // Too few places for the full request: the short phrase is tried as well.
  const asked = [];
  global.fetch = async (url, opts) => { asked.push(JSON.parse(opts.body).textQuery); return { ok: true, status: 200, json: async () => ({ places: asked.length === 1 ? places.slice(0, 1) : places }) }; };
  out = await call(recommend, body);
  assert.deepEqual(asked, ['Thai food', 'Thai restaurant']);
  assert.equal(out.body.counts.search_used, 'own words, then keywords');
  global.fetch = async (url, opts) => { sent = { url, opts }; return { ok: true, status: 200, json: async () => ({ places }) }; };
  assert.ok(!sent.url.includes('test'), 'the key is not put in the address');

  // Over the daily limit: the search still works, on the sample set.
  global.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
  out = await call(recommend, body);
  assert.equal(out.code, 200); assert.equal(out.body.source, 'sample'); assert.equal(out.body.model.data, 'fallback (google_429)');
  assert.ok(/backup list/.test(out.body.message), 'the user is told when the backup list is in use');

  // A typed place that cannot be found gives a clear message.
  global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ places: [] }) });
  out = await call(recommend, { ...body, lat: undefined, lon: undefined, place_text: 'Nowhereville' });
  assert.equal(out.code, 400); assert.ok(out.body.error.includes('Nowhereville'));
  // A request's own wording and distance drive the Google search.
  assert.equal(google.queryText({ search: 'Michelin star fine dining', cuisines: [], keywords: [] }), 'Michelin star fine dining');
  assert.equal(google.queryText({ search: 'cheap pad thai', cuisines: ['Thai'], keywords: [] }), 'cheap pad thai restaurant');
  const g = google.toRestaurant({ id: 'x', displayName: { text: 'Wonder' }, primaryTypeDisplayName: { text: 'Restaurant' }, types: ['american_restaurant', 'restaurant'], location: { latitude: 1, longitude: 1 } });
  assert.equal(g.cuisine, 'American'); assert.equal(g.description, 'American restaurant.');
  const plain = google.toRestaurant({ id: 'y', displayName: { text: 'Plain' }, primaryTypeDisplayName: { text: 'Restaurant' }, types: ['restaurant'], location: { latitude: 1, longitude: 1 } });
  assert.ok(!/Restaurant restaurant/.test(plain.description));

  // Asked to go further: a place 5 km away is allowed and shown in miles; the better rated place wins a quality request.
  const { rank } = require('../lib/rank');
  const mk = (id, lat, rating) => ({ ...google.toRestaurant(place(id, id, lat, -71.0842, open)), rating, rating_count: 500, relevance: 0.5 });
  const ranked = rank([mk('ok', 42.3650, 4.1), mk('great', 42.4050, 4.8)], { cuisines: [], tags: ['special'], budget: 'high', keywords: [], radiusKm: 8, day: 3, minutes: 19 * 60, origin: { lat: 42.3609, lon: -71.0842 }, picks: {} });
  assert.equal(ranked.top[0].r.id, 'great');
  assert.ok(/miles$/.test(ranked.top[0].distanceText));
  assert.equal(rank([mk('great', 42.4050, 4.8)], { cuisines: [], tags: [], budget: null, keywords: [], day: 3, minutes: 19 * 60, origin: { lat: 42.3609, lon: -71.0842 }, picks: {} }).top.length, 0, 'without a stated distance the usual reach applies');
  // Cuisine: Google's finer labels count, a clear mismatch gets no memory boost, and memory can change the three shown.
  const lab = (id, label, lat) => ({ ...google.toRestaurant({ ...place(id, id, lat, -71.0842, open), primaryTypeDisplayName: { text: label } }), relevance: 0.5 });
  const jq = { cuisines: ['Japanese'], tags: [], budget: null, keywords: [], day: 3, minutes: 19 * 60, origin: { lat: 42.3609, lon: -71.0842 } };
  const cands = [lab('ramen', 'Ramen restaurant', 42.3640), lab('sushi', 'Sushi restaurant', 42.3630), lab('izakaya', 'Japanese restaurant', 42.3620), lab('pizza', 'Pizza restaurant', 42.3612)];
  let rk = rank(cands, { ...jq, picks: {} });
  assert.ok(!rk.top.map((x) => x.r.id).includes('pizza'), 'a ramen shop counts as Japanese; the pizza place loses despite being nearest');
  assert.equal(rk.top.length, 3); assert.equal(rk.dropped.other_cuisine, 1);
  // Asked for Japanese with only two Japanese places: show two, not two plus a Korean one.
  const two = rank([cands[0], cands[1], lab('korean', 'Korean restaurant', 42.3612)], { ...jq, picks: {} });
  assert.deepEqual(two.top.map((x) => x.r.id).sort(), ['ramen', 'sushi']);
  // A Korean-labelled place that Google also types as Japanese is kept, but its card must not say "Korean, as asked".
  const both = { ...lab('k-j', 'Korean restaurant', 42.3612), types: 'korean restaurant japanese restaurant' };
  const mixed = rank([both], { ...jq, picks: {} }).top[0];
  assert.ok(mixed && !mixed.why.some((w) => /as asked/.test(w)));
  // Driving reaches further than walking, and shows miles instead of a walking time.
  const farSushi = lab('far-sushi', 'Sushi restaurant', 42.3612 + 0.04);
  assert.equal(rank([farSushi], { ...jq, picks: {} }).top.length, 0, 'about 4.4 km away is too far to walk');
  const driven = rank([farSushi], { ...jq, travel: 'drive', reachKm: 8, picks: {} }).top;
  assert.equal(driven.length, 1); assert.ok(/miles$/.test(driven[0].distanceText));
  // A named cuisine always reaches the search, even if the model's phrase left it out.
  assert.equal(google.queryText({ cuisines: ['Chinese'], search: 'restaurants' }), 'Chinese restaurant');
  assert.equal(google.queryText({ cuisines: ['Chinese'], search: 'cheap eats' }), 'Chinese cheap eats');
  assert.equal(google.queryText({ cuisines: ['Japanese'], search: 'late night ramen' }), 'late night ramen restaurant');
  assert.equal(google.queryText({ cuisines: [], search: 'restaurants' }), 'restaurant');
  // Three branches of one chain count as one choice.
  const chain = rank([lab('a', 'Sushi restaurant', 42.3612), lab('b', 'Sushi restaurant', 42.3613)].map((r, i) => ({ ...r, name: ['Life Alive Organic Cafe Central Square', 'Life Alive Organic Cafe Kendall Square'][i] })), { ...jq, picks: {} });
  assert.equal(chain.top.length, 1);
  // The model's rewrite is the first search; the person's own words are the backup.
  const tried = [];
  global.fetch = async (url, opts) => { tried.push(JSON.parse(opts.body).textQuery); return { ok: true, status: 200, json: async () => ({ places: [] }) }; };
  await google.getCandidates({ lat: 42.36, lon: -71.08, ask: 'somewhere cosy with wine for old friends', q: { method: 'model', search: 'cosy wine bar small plates', cuisines: [] } });
  assert.deepEqual(tried, ['cosy wine bar small plates', 'somewhere cosy with wine for old friends restaurant']);
  // Nothing of the cuisine at all: alternatives are shown and flagged.
  const none = rank([lab('pizza', 'Pizza restaurant', 42.3612)], { ...jq, picks: {} });
  assert.equal(none.cuisineMissing, true); assert.equal(none.top.length, 1);
  assert.equal(rk.memoryChanged, false);
  rk = rank(cands, { ...jq, picks: { pizza: 3 } });
  assert.ok(!rk.top.map((x) => x.r.id).includes('pizza'), 'memory does not rescue a clear cuisine mismatch');
  const four = [lab('a', 'Thai restaurant', 42.3612), lab('b', 'Thai restaurant', 42.3620), lab('c', 'Thai restaurant', 42.3630), lab('d', 'Thai restaurant', 42.3660)];
  const tq = { ...jq, cuisines: ['Thai'] };
  assert.deepEqual(rank(four, { ...tq, picks: {} }).top.map((x) => x.r.id), ['a', 'b', 'c']);
  rk = rank(four, { ...tq, picks: { d: 3 } });
  assert.ok(rk.top.map((x) => x.r.id).includes('d')); assert.equal(rk.memoryChanged, true); assert.equal(rk.memoryHits, 1);
  // Cheap needs a modest top of the range, not just a low starting figure.
  const priced = (id, from, to) => ({ ...lab(id, 'Thai restaurant', 42.3615), mains_from: from, mains_to: to });
  const cq = { ...tq, budget: 'low', tags: ['low-budget'], picks: {} };
  const pr = rank([priced('ten-twenty', 10, 20), priced('twenty-thirty', 20, 30), priced('unknown', null, null)], cq).top;
  assert.equal(pr[0].r.id, 'ten-twenty'); assert.ok(pr[0].score - pr.find((x) => x.r.id === 'twenty-thirty').score > 1.4);
  assert.ok(Math.abs(pr.find((x) => x.r.id === 'twenty-thirty').score - pr.find((x) => x.r.id === 'unknown').score) < 0.01, 'mid and unknown prices are treated alike');
    // Second-search rule: six places found, none of the cuisine asked for -> one more search with the person's own words.
  {
    const hoursAll = { periods: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ open: { day: d, hour: 11, minute: 0 }, close: { day: d, hour: 23, minute: 0 } })) };
    const gp = (id, label) => ({ id, displayName: { text: id }, primaryTypeDisplayName: { text: label }, location: { latitude: 42.3612, longitude: -71.0842 }, businessStatus: 'OPERATIONAL', regularOpeningHours: hoursAll, types: [] });
    const firstSix = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map((id) => gp(id, 'Afghan restaurant'));
    const sent = [];
    process.env.GOOGLE_MAPS_API_KEY = 'test-key';
    const prev = global.fetch;
    // The language model is mocked too: it reads the request and writes a rewrite, as on the live site.
    process.env.GROQ_API_KEY = 'test-key';
    const read = (ask) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify({ cuisines: /turkish/i.test(ask) ? ['Turkish'] : [], tags: [], budget: 'none', keywords: [], avoid: [], search: /turkish/i.test(ask) ? 'turkish restaurant for a date' : 'restaurant with outdoor seating', radius_miles: 0, cannot_check: [] }) } }] }) });
    let places = () => (sent.length === 1 ? firstSix : [gp('t1', 'Turkish restaurant'), gp('a1', 'Afghan restaurant')]);
    const mock = async (url, opts) => { if (/groq/.test(url)) return read(opts.body); sent.push(JSON.parse(opts.body).textQuery); return { ok: true, status: 200, json: async () => ({ places: places() }) }; };
    global.fetch = mock;
    const req = { ask: 'Turkish food for a date', day: 3, minutes: 19 * 60, lat: 42.3609, lon: -71.0842, party: 2 };
    let r2 = await call(recommend, req);
    assert.equal(sent.length, 2, 'a second search runs'); assert.equal(sent[0], 'turkish restaurant for a date'); assert.equal(sent[1], 'Turkish food for a date');
    assert.ok(/^ran/.test(r2.body.counts.second_search));
    assert.deepEqual(r2.body.results.map((x) => x.id), ['t1'], 'the Turkish place is found and the non-matches are not used to fill the list');
    // Neither search finds the cuisine: alternatives are shown and labelled.
    sent.length = 0;
    places = () => firstSix;
    r2 = await call(recommend, req);
    assert.equal(sent.length, 2); assert.ok(/nearest alternatives, not matches/.test(r2.body.message)); assert.equal(r2.body.results.length, 3);
    // A match in the first search: one search only.
    sent.length = 0;
    places = () => [gp('t1', 'Turkish restaurant'), ...firstSix];
    r2 = await call(recommend, req);
    assert.equal(sent.length, 1); assert.equal(r2.body.counts.second_search, 'no');
    // No cuisine asked for: one search only.
    sent.length = 0;
    r2 = await call(recommend, { ...req, ask: 'somewhere with outdoor seating' });
    assert.equal(sent.length, 1);
    global.fetch = prev; delete process.env.GROQ_API_KEY;
  }
  console.log('Google checks passed.');
})().catch((e) => { console.error(e); process.exit(1); });
