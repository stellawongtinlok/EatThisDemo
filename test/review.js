// Checks added after the code review of 29 Nov: negation, budgets, known conflicts,
// cuisine evidence, and what the memory may and may not do.
const assert = require('assert');
delete process.env.GOOGLE_MAPS_API_KEY; delete process.env.GROQ_API_KEY; delete process.env.SUPABASE_URL;
const { rank } = require('../lib/rank');
const memory = require('../lib/memory');
const recommend = require('../api/recommend');

const open = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, ['11:00-23:00']]));
const mk = (id, cuisine, extra = {}) => ({ id, name: id, cuisine, types: '', description: '', lat: 42.3612, lon: -71.0842, hours: open, operational: true, price_kind: 'person', mains_from: 20, mains_to: 30, rating: 4.4, rating_count: 300, relevance: 0.5, ...extra });
const base = { cuisines: [], tags: [], budget: null, keywords: [], avoid: [], day: 3, minutes: 19 * 60, origin: { lat: 42.3609, lon: -71.0842 }, picks: {} };
const ids = (out) => out.top.map((x) => x.r.id);

// 1. Cuisine evidence: the label, or the place's own name or description, but not a bare mention of a bar.
let out = rank([mk('a', 'Mediterranean', { description: 'Storefront serving Turkish and Mediterranean food.' }), mk('b', 'Mediterranean'), mk('c', 'Turkish')], { ...base, cuisines: ['Turkish'] });
assert.deepEqual(ids(out).sort(), ['a', 'c'], 'a place described as Turkish counts; an unrelated Mediterranean place does not');
assert.ok(!out.top.find((x) => x.r.id === 'a').why.some((w) => /as asked/.test(w)), '"as asked" still needs the label itself');
out = rank([mk('grill', 'American', { description: 'Dining room and bar.' }), mk('real', 'Cocktail bar')], { ...base, cuisines: ['Bar or pub'] });
assert.deepEqual(ids(out), ['real'], 'a restaurant that mentions a bar is not a bar');
out = rank([mk('x', 'Mediterranean'), mk('y', 'Restaurant')], { ...base, cuisines: ['Lebanese'] });
assert.equal(out.cuisineMissing, true); assert.equal(out.top.length, 2, 'no verified match: alternatives are shown and flagged, not hidden');

// 1b. A food and a kind of place together: the food is required, the bar is a preference.
out = rank([mk('plainbar', 'Cocktail bar', { relevance: 1 }), mk('steak', 'Steak house', { relevance: 0.2 }), mk('steakbar', 'Steak house', { types: 'steak_house bar', relevance: 0.2 })], { ...base, cuisines: ['Steakhouse'], kindPreferred: ['Bar or pub'] });
assert.ok(!ids(out).includes('plainbar'), 'a bar with no evidence of steak is not shown for "steak at a bar"');
assert.equal(ids(out)[0], 'steakbar', 'a steak house that is also a bar comes first');
out = rank([mk('s1', 'Steak house', { rating: 4.9, relevance: 1 }), mk('s2', 'Steak house', { rating: 4.9, relevance: 1 }), mk('s3', 'Steak house', { rating: 4.9, relevance: 1 }), mk('b1', 'Steak house', { types: 'bar', rating: 4.0, relevance: 0 }), mk('b2', 'Steak house', { types: 'bar', rating: 4.0, relevance: 0 }), mk('b3', 'Steak house', { types: 'bar', rating: 4.0, relevance: 0 })], { ...base, cuisines: ['Steakhouse'], kindPreferred: ['Bar or pub'] });
assert.deepEqual(ids(out).sort(), ['b1', 'b2', 'b3'], 'when three places have the food and are a bar, only those are shown');

// 2. Known conflicting evidence beats everything else, including a strong memory.
const rock = mk('rock', 'Middle Eastern', { description: 'Rock venue featuring underground and indie bands.', relevance: 1, rating: 4.9 });
const quiet = { ...base, wantsQuiet: true };
out = rank([rock, mk('q1', 'Turkish'), mk('q2', 'Turkish'), mk('q3', 'Turkish')], { ...quiet, picks: { rock: 9 } });
assert.ok(!ids(out).includes('rock'), 'a live-music venue is not shown for a quiet request when three others exist');
out = rank([rock, mk('q1', 'Turkish')], { ...quiet, picks: { rock: 9 } });
assert.deepEqual(ids(out), ['q1', 'rock'], 'with too few others it is shown last');
assert.equal(out.top[1].boost, 0, 'earlier picks do not lift a place with a known conflict');
out = rank([rock, mk('q1', 'Turkish')], base);
assert.equal(out.top.find((x) => x.r.id === 'rock').conflicts.length, 0, 'the same venue is not penalised when quiet was not asked for');
out = rank([mk('sb', 'Sports bar'), mk('p1', 'Pizza'), mk('p2', 'Pizza'), mk('p3', 'Pizza')], { ...base, avoid: ['sports bar'] });
assert.ok(!ids(out).includes('sb'), 'something the person said to avoid is not shown when alternatives exist');

out = rank([mk('reg', 'Pizza', { description: 'Circa-1926 local chain for thin-crust pizzas.' }), mk('p1', 'Pizza'), mk('p2', 'Pizza'), mk('p3', 'Pizza')], { ...base, avoid: ['chains'] });
assert.ok(!ids(out).includes('reg'), '"no chains" catches a listing that calls itself a chain');

// 2b. Google's yes/no attributes: confirmed wishes count for a place, stated opposites count against, unknown is neither.
const veg = { ...base, said: 'vegetarian friendly dinner' };
out = rank([mk('yes', 'Indian', { attrs: { servesVegetarianFood: true } }), mk('unknown', 'Indian', { relevance: 0.6 }), mk('no', 'Steak house', { relevance: 1, attrs: { servesVegetarianFood: false } })], veg);
assert.deepEqual(ids(out), ['yes', 'unknown', 'no']);
assert.ok(out.top[0].why.some((w) => /Google says it serves vegetarian food/.test(w)));
assert.equal(out.top[1].conflicts.length, 0); assert.equal(out.top[2].conflicts.length, 1);
out = rank([mk('band', 'Thai', { relevance: 1, attrs: { liveMusic: true } }), mk('q1', 'Thai'), mk('q2', 'Thai'), mk('q3', 'Thai')], { ...quiet, said: 'a quiet place for thai' });
assert.ok(!ids(out).includes('band'), 'a place Google lists with live music is not shown for a quiet request when three others exist');
out = rank([mk('band', 'Thai', { attrs: { liveMusic: true } })], { ...base, said: 'thai food' });
assert.equal(out.top[0].conflicts.length, 0, 'live music is no problem when quiet was not asked for');
out = rank([mk('tv', 'American', { attrs: { goodForWatchingSports: true } }), mk('p1', 'Pizza'), mk('p2', 'Pizza'), mk('p3', 'Pizza')], { ...base, said: 'dinner, not a sports bar', avoid: ['sports bar'] });
assert.ok(!ids(out).includes('tv'));
out = rank([mk('patio', 'Italian', { attrs: { outdoorSeating: true } })], { ...base, said: 'italian, no outdoor seating please' });
assert.ok(!out.top[0].why.some((w) => /outdoor/.test(w)), 'a wish stated in the negative is not treated as wanted');
out = rank([mk('big', 'Indian', { attrs: { goodForGroups: true } })], { ...base, said: 'indian for the team', party: 8 });
assert.ok(out.top[0].why.some((w) => /good for groups/.test(w)));

// 3. A stated budget: a range starting above it is a conflict; a range inside it is evidence for; unknown is neither.
const dear = mk('dear', 'Italian', { mains_from: 30, mains_to: 80 });
const fits = mk('fits', 'Italian', { mains_from: 10, mains_to: 20 });
const unknown = mk('unknown', 'Italian', { mains_from: null, mains_to: null });
out = rank([dear, fits, unknown], { ...base, budgetCap: 25 });
assert.deepEqual(ids(out), ['fits', 'unknown', 'dear']);
assert.equal(out.top[1].conflicts.length, 0); assert.equal(out.top[2].conflicts.length, 1);

// 4. Memory: only eligible places can benefit, and a wrong cuisine gets nothing.
const shut = mk('shut', 'Thai', { hours: Object.fromEntries(Object.keys(open).map((d) => [d, ['11:00-15:00']])) });
out = rank([shut, mk('t1', 'Thai')], { ...base, cuisines: ['Thai'], picks: { shut: 50 } });
assert.deepEqual(ids(out), ['t1'], 'fifty picks do not reopen a closed restaurant');
out = rank([mk('pizza', 'Pizza'), mk('t1', 'Thai')], { ...base, cuisines: ['Thai'], picks: { pizza: 50 } });
assert.deepEqual(ids(out), ['t1']);
out = rank([mk('t1', 'Thai', { relevance: 1 }), mk('t2', 'Thai', { relevance: 0.9 })], { ...base, cuisines: ['Thai'], picks: { t2: 50 } });
assert.ok(out.top.find((x) => x.r.id === 't2').boost <= 1.5, 'the lift from memory is capped however many people picked');

// 5. Memory: which earlier requests count as similar.
const sim = (a, b) => memory.similar(memory.signature(a), memory.signature(b));
assert.equal(sim({ cuisines: [], tags: ['group'] }, { cuisines: ['Chinese'], tags: ['group'] }), false, 'a bare "group" request is not linked to a group\'s dim sum pick');
assert.equal(sim({ cuisines: [], tags: ['group'] }, { cuisines: [], tags: ['group'] }), true);
assert.equal(sim({ cuisines: ['Mexican'], tags: [] }, { cuisines: ['Mexican'], tags: ['group'] }), true);
assert.equal(sim({ cuisines: ['Mexican'], tags: ['date'] }, { cuisines: ['Italian'], tags: ['date'] }), false);
assert.equal(sim({ cuisines: ['Cafe'], tags: [] }, { cuisines: ['Ethiopian'], tags: ['sharing'] }), false);

// 6. Negation, through the whole request path (keyword reading, backup restaurant list).
const call = async (body) => { let o = null; const res = { status() { return this; }, json(b) { o = b; return this; } }; await recommend({ method: 'POST', body }, res); return o; };
(async () => {
  const b = { day: 3, minutes: 19 * 60, lat: 42.3609, lon: -71.0842, party: 2 };
  let r = await call({ ...b, ask: 'Pizza for six people, no chains and no burgers' });
  assert.deepEqual(r.interpreted.cuisines, ['Italian'], '"no burgers" must not become a wish for burgers');
  r = await call({ ...b, ask: 'sushi, not thai' });
  assert.deepEqual(r.interpreted.cuisines, ['Japanese']);
  r = await call({ ...b, ask: 'thai or sushi' });
  assert.deepEqual(r.interpreted.cuisines.sort(), ['Japanese', 'Thai']);
  r = await call({ ...b, ask: 'dinner under $30 each before drinks' });
  assert.equal(r.interpreted.budget_cap, 30); assert.ok(!r.interpreted.cuisines.includes('Bar or pub'));
  r = await call({ ...b, ask: 'i want a nice steak dinner at a bar with a cocktail' });
  assert.deepEqual(r.interpreted.cuisines, ['Steakhouse'], 'steak at a bar: the steak is the requirement, not the bar');
  r = await call({ ...b, ask: 'Good cocktail bar. not tacky. classy.' });
  assert.deepEqual(r.interpreted.cuisines, ['Bar or pub'], 'a bar request with no food stays a bar request');
  r = await call({ ...b, ask: 'dinner, please do not send us to a sports bar' });
  assert.ok(!r.interpreted.cuisines.includes('Bar or pub'));
  r = await call({ ...b, ask: 'thai within 2 miles, up to $40' });
  assert.equal(r.interpreted.budget_cap, 40);
  r = await call({ ...b, ask: 'thai up to 2 miles away' });
  assert.equal(r.interpreted.budget_cap, null, 'a distance is not a budget');
  r = await call({ ...b, ask: 'Bagels and eggs before an early meeting' });
  assert.ok(!r.interpreted.cuisines.includes('Cafe'), 'a cafe is not assumed unless the person says cafe');
  r = await call({ ...b, ask: 'a good cocktail bar, not tacky' });
  assert.ok(r.interpreted.cuisines.includes('Bar or pub'));
  r = await call({ ...b, ask: 'turkish food, please do not send us to a sports bar' });
  assert.ok(!r.interpreted.cuisines.includes('Bar or pub'));
  r = await call({ ...b, ask: 'a quiet place where we can hear each other' });
  assert.ok(r.interpreted.cannot.includes('noise level'), 'quiet is always listed as something we cannot confirm');
  assert.equal(r.interpreted.wants_quiet, true);
  // 7. When the language model refuses a call, the keyword reading is used, the page says so, and the reason is kept.
  process.env.GROQ_API_KEY = 'test-key';
  const realFetch = global.fetch;
  global.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'Rate limit reached for model on tokens per minute (TPM)' } }), headers: { get: (h) => (h === 'retry-after' ? '7' : null) } });
  r = await call({ ...b, ask: 'sushi for two' });
  assert.ok(/simpler search this time/.test(r.message), 'the person is told when the simpler reading was used');
  assert.equal(r.model.interpret, 'fallback (http_429)');
  assert.ok(/Rate limit reached/.test(r.model.read_error) && /retry-after 7s/.test(r.model.read_error), 'the provider\'s own reason is recorded');
  assert.equal(typeof r.model.read_ms, 'number');
  assert.deepEqual(r.interpreted.cuisines, ['Japanese'], 'the keyword reading still finds the cuisine');
  const diag = JSON.parse(r.reasons_for.diag);
  assert.equal(diag.read_by, 'fallback'); assert.ok(!('ask' in diag) && !('visitor' in diag), 'the technical record holds no request text and no browser code');
  global.fetch = realFetch; delete process.env.GROQ_API_KEY;
  r = await call({ ...b, ask: 'sushi for two' });
  assert.ok(!/simpler search/.test(r.message || ''), 'no such note when no language model is configured at all');
  console.log('Review checks passed.');
})().catch((e) => { console.error(e); process.exit(1); });
