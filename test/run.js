// Plain checks for the parts that must not be wrong. Run with: npm test
const assert = require('assert');
const { statusAt } = require('../lib/hours');
const { interpret } = require('../lib/interpret');
const { rank } = require('../lib/rank');
const data = require('../data/restaurants.json').restaurants;
const recommend = require('../api/recommend');
const choose = require('../api/choose');

function call(handler, body, method = 'POST') {
  return new Promise((resolve) => {
    const res = { code: 200, status(c) { this.code = c; return this; }, json(o) { resolve({ code: this.code, body: o }); } };
    handler({ method, body }, res);
  });
}

(async () => {
  // Hours
  const h = { mon: ['17:00-22:00'], tue: [], wed: ['11:30-14:00', '16:00-22:00'], thu: null, fri: ['17:00-01:00'], sat: ['10:00-23:00'], sun: [] };
  assert.equal(statusAt(h, 0, 18 * 60).state, 'open');
  assert.equal(statusAt(h, 0, 16 * 60).state, 'closed');
  assert.equal(statusAt(h, 1, 19 * 60).state, 'closed');
  assert.equal(statusAt(h, 2, 15 * 60).state, 'closed', 'between sittings');
  assert.equal(statusAt(h, 3, 19 * 60).state, 'unknown');
  assert.equal(statusAt(h, 5, 30).state, 'open', 'Friday sitting runs past midnight into Saturday');
  assert.equal(statusAt(h, 5, 90).state, 'closed');
  assert.equal(statusAt(h, 4, 23 * 60).closesIn, 120);

  // Request reading
  const q = interpret('Dinner with two classmates near Sloan, something to share, not too pricey', 3);
  assert.deepEqual(q.tags, ['group', 'low-budget', 'sharing']);
  assert.equal(q.budget, 'low');
  assert.deepEqual(interpret('sushi for a date', 2).cuisines, ['Japanese']);
  assert.equal(interpret('a bar', 2).cuisines.includes('Bar or pub'), true);
  assert.equal(interpret('barbecue', 2).cuisines.includes('Bar or pub'), false, 'whole words only');

  // Ranking never returns a closed or far-away place
  const sloan = { lat: 42.3609, lon: -71.0842 };
  for (let day = 0; day < 7; day += 1) {
    for (const minutes of [9 * 60, 12 * 60 + 30, 15 * 60, 19 * 60, 22 * 60 + 30, 23 * 60 + 45]) {
      const out = rank(data, { ...q, day, minutes, origin: sloan, picks: {} });
      for (const x of out.top) {
        const st = statusAt(x.r.hours, day, minutes);
        assert.equal(st.state, 'open', `${x.r.name} shown while not open`);
        assert.ok(st.closesIn >= 45, `${x.r.name} shown while about to close`);
        assert.ok(x.walk <= 60, `${x.r.name} too far`);
      }
    }
  }
  // Far from every restaurant: nothing is shown rather than something distant
  assert.equal(rank(data, { ...q, day: 4, minutes: 19 * 60, origin: { lat: 42.9, lon: -71.9 }, picks: {} }).top.length, 0);
  // The memory boost is capped
  const base = rank(data, { ...q, day: 4, minutes: 19 * 60, origin: sloan, picks: {} }).top;
  const id = base[0].r.id;
  const a = rank(data, { ...q, day: 4, minutes: 19 * 60, origin: sloan, picks: { [id]: 3 } }).top.find((x) => x.r.id === id).score;
  const b = rank(data, { ...q, day: 4, minutes: 19 * 60, origin: sloan, picks: { [id]: 300 } }).top.find((x) => x.r.id === id).score;
  assert.equal(a, b);

  // Endpoints
  const ok = await call(recommend, { ask: 'Thai food, not too pricey', day: 3, minutes: 19 * 60, lat: sloan.lat, lon: sloan.lon, party: 2 });
  assert.equal(ok.code, 200); assert.ok(ok.body.results.length >= 1 && ok.body.results.length <= 3);
  assert.equal((await call(recommend, { ask: '', day: 3, minutes: 600, lat: 1, lon: 1 })).code, 400);
  assert.equal((await call(recommend, {}, 'GET')).code, 405);
  assert.equal((await call(choose, { request_id: ok.body.request_id, choice: ok.body.shown[0], shown: ok.body.shown })).code, 200);
  assert.equal((await call(choose, { request_id: ok.body.request_id, choice: 'not-shown', shown: ok.body.shown })).code, 400);
  assert.equal((await call(choose, { request_id: ok.body.request_id, choice: 'none', shown: ok.body.shown })).code, 200);

  console.log('All checks passed.');
  for (const ask of ['Dinner with two classmates near Sloan, something to share, not too pricey', 'sushi date night, happy to splurge', 'quick lunch']) {
    const mins = ask.includes('lunch') ? 12 * 60 + 30 : 19 * 60;
    const r = await call(recommend, { ask, day: 3, minutes: mins, lat: sloan.lat, lon: sloan.lon, party: 3 });
    console.log(`\n"${ask}" -> tags ${JSON.stringify(r.body.interpreted)} eligible ${r.body.counts.eligible} dropped ${JSON.stringify(r.body.counts.dropped)}`);
    for (const x of r.body.results) console.log(`  ${x.name} | ${x.cuisine} | ${x.walk_min} min | ${x.price_text} | ${x.open_text} | ${x.why.join('; ')}`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
