// NOT DEPLOYED. Kept as a record of how the final six checks of 30 Nov were run.
// TEMPORARY: the six checks run on 30 Nov after the second-search rule was added. Nothing is saved as a pick.
const recommend = require('../api/recommend');
const P = { sloan: [42.3609, -71.0842], central: [42.3655, -71.1038], harvard: [42.3736, -71.119], backbay: [42.3496, -71.0776] };
const T = 'I want a quiet place for a first date where we can actually hear each other. Turkish food would be lovely and I can spend up to $40 each on food. Please do not send us to a sports bar.';
const CASES = [
  [T, 'harvard', 5, 1140, 'drive', 2], [T, 'harvard', 5, 1140, 'drive', 2],
  ['I am meeting two classmates after lectures and we want dinner that we can share. Please find Lebanese food under $30 each before drinks; we do not want a takeaway counter.', 'central', 1, 1140, 'walk', 3],
  ['chinese food', 'sloan', 0, 1170, 'walk', 2],
  ['I want ramen', 'harvard', 3, 750, 'walk', 1],
  ['dinner somewhere with outdoor seating', 'backbay', 4, 1140, 'walk', 2],
];
module.exports = async (req, res) => {
  const c = CASES[Number((req.query || {}).n)];
  if (!c) return res.status(400).json({ error: 'n must be 0 to 5' });
  const [ask, place, day, minutes, travel, party] = c;
  let out = null;
  const fake = { status() { return this; }, json(b) { out = b; return this; } };
  await recommend({ method: 'POST', body: { ask, day, minutes, lat: P[place][0], lon: P[place][1], area: 'TEST', party, travel, visitor: 'TEST-CHECK' } }, fake);
  const i = out.interpreted;
  return res.status(200).json({ check: Number(req.query.n) + 1, cards_ms: out.ms, read_by: out.model.interpret, search: out.counts.search_text, search_used: out.counts.search_used, second_search: out.counts.second_search, cuisine_matches: out.counts.cuisine_matches, found: out.counts.considered, eligible: out.counts.eligible, cuisines: i.cuisines, dishes: i.keywords, avoid: i.avoid, cap: i.budget_cap, note: out.message, shown: out.results.map((r) => `${r.name} | ${r.cuisine} | ${(r.why || []).join('; ')}`) });
};
