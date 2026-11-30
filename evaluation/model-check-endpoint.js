// NOT DEPLOYED. Kept as a record of how the 30 Nov model comparison was run.
// TEMPORARY, evaluation only: the same request read by the smaller and the larger model,
// reported AFTER the app's own checks have run. GET /api/modelcheck?n=0..14  Nothing is saved as a pick.
const recommend = require('../api/recommend');
const CASES = [
  'chinese food',
  'I am meeting two classmates after lectures and we want dinner that we can share. Please find Lebanese food under $30 each before drinks; we do not want a takeaway counter.',
  'a quiet place for Thai food',
  'Good cocktail bar. not tacky. classy.',
  'Pizza for six people, no chains and no burgers',
  'Dinner for under $15 per person, including a drink',
  'A sit-down dessert place for cake and tea, not ice cream',
  'I want a quiet place for a first date where we can actually hear each other. Turkish food would be lovely and I can spend up to $40 each on food. Please do not send us to a sports bar.',
  'My parents are visiting and one finds stairs difficult. We would like Portuguese fish dishes, with step-free entry and guaranteed parking right outside. Can you find somewhere with no wait?',
  'Bagels and eggs before an early meeting',
  'spicy noodles, really hungry, nothing expensive',
  'I want ramen',
  'vegetarian friendly dinner, my friend does not eat meat',
  'We have just finished a long exam and want to sit somewhere for a proper meal. A comforting Indian curry and rice sounds good, but please avoid a fancy tasting menu. We are a group of eight.',
  'sushi within 1 mile, max $25 each, no all-you-can-eat',
];
const run = async (body) => { let out = null; const res = { status() { return this; }, json(b) { out = b; return this; } }; await recommend({ method: 'POST', body }, res); return out; };
const view = (o) => { const i = o.interpreted; return { read_by: o.model.interpret, read_ms: o.model.read_ms, sent_to_google: o.counts.search_text, cuisines: i.cuisines, dishes: i.keywords, avoid: i.avoid, budget: i.budget, cap: i.budget_cap, radius_km: i.radius_km, quiet: i.wants_quiet, cannot_check: i.cannot, tags: i.tags, shown: o.results.map((r) => `${r.name} (${r.cuisine})`).sort() }; };
module.exports = async (req, res) => {
  const ask = CASES[Number((req.query || {}).n)];
  if (!ask) return res.status(400).json({ error: 'n must be 0 to 14' });
  const body = { ask, day: 2, minutes: 19 * 60, lat: 42.3655, lon: -71.1038, area: 'TEST', party: 2, travel: 'walk', visitor: 'TEST-MODELCHECK', search_mode: 'rewrite' };
  const small = await run({ ...body, read_model: 'openai/gpt-oss-20b' });
  const large = await run({ ...body, read_model: 'openai/gpt-oss-120b' });
  return res.status(200).json({ n: Number(req.query.n) + 1, ask: ask.slice(0, 70), small_20b: view(small), large_120b: view(large) });
};
