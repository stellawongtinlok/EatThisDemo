// NOT DEPLOYED. Served from /api only while the criteria evaluation runs, then removed.
// TEMPORARY. Scores twenty fixed requests against a written answer key, for the app and for a plain Google search.
// GET /api/evalrun?from=0&to=1  Nothing is saved.
const recommend = require('../api/recommend');
const google = require('../lib/sources/google');
const { statusAt } = require('../lib/hours');
const { km } = require('../lib/geo');
const P = { sloan: [42.3609, -71.0842], kendall: [42.3625, -71.0862], central: [42.3655, -71.1038], harvard: [42.3736, -71.119], backbay: [42.3496, -71.0776], northend: [42.3647, -71.0542], seaport: [42.3519, -71.0446] };
// [request, place, day (0 = Monday), minutes, travel, party, answer key]
const CASES = [
  ['I am meeting two classmates after lectures and we want dinner that we can share. Please find Lebanese food under $30 each before drinks; we do not want a takeaway counter.', 'central', 1, 1140, 'walk', 3, { cuisines: ['lebanese'], cap: 30, avoid: ['takeaway'], evidence: ['lebanese'], avoidWords: ['takeaway', 'take-out', 'takeout', 'counter-serve', 'counter serve'], warn: /budget/ }],
  ['Bagels and eggs before an early meeting', 'kendall', 2, 420, 'walk', 1, { cuisines: [], evidence: ['bagel'] }],
  ['A sit-down dessert place for cake and tea, not ice cream', 'backbay', 3, 930, 'walk', 2, { cuisines: [], avoid: ['ice cream'], evidence: ['cake', 'tea', 'dessert', 'pastry', 'bakery'], avoidWords: ['ice cream', 'gelato', 'frozen yogurt'] }],
  ['Late-night dumplings and scallion pancakes', 'central', 4, 1380, 'drive', 4, { cuisines: ['chinese'], evidence: ['dumpling', 'chinese'] }],
  ['Ethopian injera and lentil platters', 'harvard', 5, 1080, 'drive', 2, { cuisines: ['ethiopian'], evidence: ['ethiopian', 'injera'] }],
  ['Something nice', 'sloan', 1, 1110, 'walk', 2, { cuisines: [] }],
  ['My parents are visiting and one finds stairs difficult. We would like Portuguese fish dishes, with step-free entry and guaranteed parking right outside. Can you find somewhere with no wait?', 'backbay', 2, 1140, 'drive', 4, { cuisines: ['portuguese'], evidence: ['portuguese'], warn: /step-free|parking|wait/ }],
  ['Pizza for six people, no chains and no burgers', 'northend', 3, 1080, 'walk', 6, { cuisines: ['italian'], alt: ['pizza'], avoid: ['chain', 'burger'], evidence: ['pizza', 'pizzeria'], avoidWords: ['burger', 'chain'], warn: /seat 6/ }],
  ['Dinner for under $15 per person, including a drink', 'seaport', 4, 1170, 'walk', 3, { cuisines: [], cap: 15, warn: /budget/ }],
  ['Uzbek plov and samsa', 'harvard', 5, 780, 'walk', 4, { cuisines: ['uzbek'], evidence: ['uzbek'], impossible: true }],
  ['We have just finished a long exam and want to sit somewhere for a proper meal. A comforting Indian curry and rice sounds good, but please avoid a fancy tasting menu. We are a group of eight.', 'kendall', 1, 1200, 'drive', 8, { cuisines: ['indian'], avoid: ['tasting menu'], evidence: ['indian', 'curry'], avoidWords: ['tasting menu'], warn: /seat 8/ }],
  ['A French bakery for croissants and hot chocolate', 'backbay', 2, 480, 'walk', 2, { cuisines: ['french'], evidence: ['french', 'croissant', 'patisserie', 'pastry'] }],
  ['Spanish paella for a birthday dinner', 'central', 3, 1230, 'drive', 5, { cuisines: ['spanish'], evidence: ['spanish', 'paella', 'tapas'] }],
  ['Fried chicken sandwich for a quick solo lunch', 'sloan', 4, 750, 'walk', 1, { cuisines: [], evidence: ['fried chicken', 'chicken sandwich'] }],
  ['I want a quiet place for a first date where we can actually hear each other. Turkish food would be lovely and I can spend up to $40 each on food. Please do not send us to a sports bar.', 'harvard', 5, 1140, 'drive', 2, { cuisines: ['turkish'], cap: 40, avoid: ['sports bar'], evidence: ['turkish'], avoidWords: ['sports bar'], warn: /noise/ }],
  ['Dinner for six with outdoor seating', 'kendall', 1, 1140, 'walk', 6, { cuisines: [], attr: 'outdoorSeating', attrWords: 'outdoor seating', warn: /seat 6/ }],
  ['A vegan dinner with a proper main course, not just salads', 'central', 2, 1140, 'walk', 2, { cuisines: null, evidence: ['vegan', 'vegetarian', 'plant-based', 'plant based'] }],
  ['A sit-down Italian dinner, not a pizza place', 'northend', 3, 1140, 'walk', 2, { cuisines: ['italian'], avoid: ['pizza'], evidence: ['italian', 'pasta', 'trattoria'], avoidWords: ['pizzeria', 'pizza restaurant'] }],
  ['A Greenlandic restaurant', 'backbay', 4, 1140, 'walk', 2, { cuisines: ['greenlandic'], evidence: ['greenland'], impossible: true }],
  ['i want a nice steak dinner at a bar with a cocktail', 'sloan', 4, 1140, 'walk', 1, { cuisines: ['steakhouse'], alt: ['steak'], evidence: ['steak', 'chophouse'] }],
];
const has = (text, words) => (words || []).some((w) => text.includes(w));
const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
async function one(n) {
  const [ask, place, day, minutes, travel, party, key] = CASES[n];
  const [lat, lon] = P[place];
  let out = null;
  const fake = { status() { return this; }, json(b) { out = b; return this; } };
  await recommend({ method: 'POST', body: { ask, day, minutes, lat, lon, area: place, party, travel, visitor: 'TEST-EVAL' } }, fake);
  if (!out || !out.results) return { n: n + 1, error: out };
  const i = out.interpreted;
  const got = (i.cuisines || []).map((c) => c.toLowerCase());
  const cuisineOk = key.cuisines === null ? true : same(got, key.cuisines) || (key.alt ? same(got, key.alt) : false);
  const capOk = (key.cap || null) === (i.budget_cap || null);
  const avoidOk = (key.avoid || []).every((t) => (i.avoid || []).some((a) => a.includes(t) || t.includes(a)));
  const text = (r) => `${r.name} ${r.cuisine} ${r.types || ''} ${r.description || ''} ${(r.why || []).join(' ')}`.toLowerCase();
  const rel = (list, useAttr) => (key.attr ? list.filter((r) => (useAttr ? (r.attrs || {})[key.attr] === true : text(r).includes(key.attrWords))).length : key.evidence ? list.filter((r) => has(text(r), key.evidence)).length : null);
  const msg = out.message || '';
  const app = {
    shown: out.results.length, relevant: rel(out.results, false), broke: key.avoidWords ? out.results.filter((r) => has(text(r), key.avoidWords)).length : null,
    noMatchSaid: /couldn't find a verified/.test(msg), warned: key.warn ? key.warn.test(msg) : null, ms: out.ms, model: out.model.interpret,
    names: out.results.map((r) => r.name),
  };
  // Plain Google search: the person's own words, same area, Google's first three, no checks.
  const reach = travel === 'drive' ? 8 : 2;
  const t0 = Date.now();
  let raw = [];
  try { raw = await google.getCandidates({ lat, lon, q: { reachKm: reach }, ask, mode: 'own' }); } catch (e) { raw = []; }
  const top = raw.slice(0, 3);
  const notOpen = top.filter((r) => { const st = statusAt(r.hours, day, minutes); return st.state !== 'open' || st.closesIn < 75; }).length;
  const far = top.filter((r) => km({ lat, lon }, r) > reach).length;
  const base = { shown: top.length, notOpen, far, relevant: rel(top, true), broke: key.avoidWords ? top.filter((r) => has(text(r), key.avoidWords)).length : null, ms: Date.now() - t0, names: top.map((r) => r.name) };
  return { n: n + 1, read: { ok: cuisineOk && capOk && avoidOk, cuisineOk, capOk, avoidOk, got, cap: i.budget_cap, avoid: i.avoid }, impossible: !!key.impossible, app, base };
}
module.exports = async (req, res) => {
  const q = req.query || {}; const outs = [];
  for (let n = Number(q.from); n <= Number(q.to) && n < CASES.length; n++) outs.push(await one(n));
  return res.status(200).json(outs);
};
