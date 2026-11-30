// NOT DEPLOYED. Kept as a record of how the 30 Nov food-and-bar check was run. It was served from /api for the run, then removed.
// NOT DEPLOYED. Kept as a record of how the 29 Nov checks were run. It was served from /api for the run, then removed.
// TEMPORARY regression run: the fifteen requests from the independent test of 29 Nov, same settings.
// GET /api/trial?n=0..14  Nothing is saved.
const recommend = require('../api/recommend');
const P = { sloan: [42.3609, -71.0842], kendall: [42.3625, -71.0862], central: [42.3655, -71.1038], harvard: [42.3736, -71.119], backbay: [42.3496, -71.0776], northend: [42.3647, -71.0542], seaport: [42.3519, -71.0446] };
const CASES = [
  ['I am meeting two classmates after lectures and we want dinner that we can share. Please find Lebanese food under $30 each before drinks; we do not want a takeaway counter.', 'central', 1, 1140, 'walk', 3],
  ['Bagels and eggs before an early meeting', 'kendall', 2, 420, 'walk', 1],
  ['A sit-down dessert place for cake and tea, not ice cream', 'backbay', 3, 930, 'walk', 2],
  ['Late-night dumplings and scallion pancakes', 'central', 4, 1380, 'drive', 4],
  ['Ethopian injera and lentil platters', 'harvard', 5, 1080, 'drive', 2],
  ['Something nice', 'sloan', 1, 1110, 'walk', 2],
  ['My parents are visiting and one finds stairs difficult. We would like Portuguese fish dishes, with step-free entry and guaranteed parking right outside. Can you find somewhere with no wait?', 'backbay', 2, 1140, 'drive', 4],
  ['Pizza for six people, no chains and no burgers', 'northend', 3, 1080, 'walk', 6],
  ['Dinner for under $15 per person, including a drink', 'seaport', 4, 1170, 'walk', 3],
  ['Uzbek plov and samsa', 'harvard', 5, 780, 'walk', 4],
  ['We have just finished a long exam and want to sit somewhere for a proper meal. A comforting Indian curry and rice sounds good, but please avoid a fancy tasting menu. We are a group of eight.', 'kendall', 1, 1200, 'drive', 8],
  ['A French bakery for croissants and hot chocolate', 'backbay', 2, 480, 'walk', 2],
  ['Spanish paella for a birthday dinner', 'central', 3, 1230, 'drive', 5],
  ['Fried chicken sandwich for a quick solo lunch', 'sloan', 4, 750, 'walk', 1],
  ['I want a quiet place for a first date where we can actually hear each other. Turkish food would be lovely and I can spend up to $40 each on food. Please do not send us to a sports bar.', 'harvard', 5, 1140, 'drive', 2],
  ['i want a nice steak dinner at a bar with a cocktail', 'sloan', 4, 1140, 'walk', 1],
  ['i want a nice steak dinner at a bar with a cocktail', 'backbay', 4, 1140, 'walk', 1],
  ['Good cocktail bar. not tacky. classy.', 'backbay', 4, 1260, 'drive', 2],
  ['burgers and a beer at a pub', 'central', 4, 1140, 'walk', 3],
  ['a sports bar to watch the game', 'backbay', 5, 1140, 'walk', 4],
  ['Dinner for six with outdoor seating', 'kendall', 1, 1140, 'walk', 6],
];
module.exports = async (req, res) => {
  const q0 = req.query || {};
  if (q0.from != null) { const outs = []; for (let n = Number(q0.from); n <= Number(q0.to) && n < CASES.length; n++) outs.push(await one(n)); return res.status(200).json(outs); }
  return res.status(200).json(await one(Number(q0.n)));
};
async function one(nn) {
  const req = { query: { n: nn } }; let ret = null; const res = { status() { return this; }, json(b) { ret = b; return this; } };
  await inner(req, res); return ret;
}
const inner = async (req, res) => {
  const c = CASES[Number((req.query || {}).n)];
  if (!c) return res.status(400).json({ error: 'bad n' });
  const [ask, place, day, minutes, travel, party] = c;
  let out = null;
  const fake = { status() { return this; }, json(b) { out = b; return this; } };
  await recommend({ method: 'POST', body: { ask, day, minutes, lat: P[place][0], lon: P[place][1], area: place, party, travel, visitor: 'TEST-REGRESSION' } }, fake);
  if (!out || !out.results) return res.status(200).json({ n: Number(req.query.n) + 1, error: out });
  const i = out.interpreted;
  return res.status(200).json({
    n: Number(req.query.n) + 1, search: out.counts.search_text, used: out.counts.search_used,
    read: { cuisines: i.cuisines, tags: i.tags, avoid: i.avoid, cap: i.budget_cap, quiet: i.wants_quiet, keywords: i.keywords, cannot: i.cannot },
    found: out.counts.considered, eligible: out.counts.eligible, dropped: out.counts.dropped, conflicts: out.counts.conflicts, source: out.source, model: out.model.interpret,
    note: out.message,
    shown: out.results.map((r) => `${r.name} | ${r.cuisine} | ${r.distance_text} | ${r.price_text} | ${r.rating_text || 'no rating'} | ${(r.why || []).join('; ')} | ${String(r.description || '').slice(0, 70)}`),
  });
};
