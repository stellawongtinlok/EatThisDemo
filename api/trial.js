// TEMPORARY regression run: the fifteen requests from the independent test of 29 Nov, same settings.
// GET /api/trial?n=0..14  Nothing is saved.
const recommend = require('./recommend');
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
  ['a quiet place for Thai food', 'central', 5, 1140, 'walk', 2],
  ['vegetarian friendly dinner, my friend does not eat meat', 'harvard', 3, 1140, 'walk', 2],
  ['dinner somewhere with outdoor seating and good wine', 'backbay', 4, 1140, 'walk', 2],
  ['kid friendly, pizza, early dinner', 'harvard', 6, 1020, 'walk', 4],
];
module.exports = async (req, res) => {
  const c = CASES[Number((req.query || {}).n)];
  if (!c) return res.status(400).json({ error: 'n must be 0 to 18' });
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
