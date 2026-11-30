// TEMPORARY, for one evaluation run: compares two ways of searching Google for the same request.
// GET /api/compare?n=0..9  A = the person's own words, B = the language model's rewrite.
const llm = require('../lib/llm');
const google = require('../lib/sources/google');
const { rank } = require('../lib/rank');

const ASKS = [
  "I'm meeting two old friends I haven't seen in years. We want somewhere cosy where we can talk for hours, share a few plates and have some wine, nothing too fancy or loud",
  'chinese food',
  'dinner with two classmates, something to share, not too pricey',
  'date night, somewhere a bit special, we both love pasta',
  'quick cheap bite before class, I only have 30 minutes',
  'my parents are visiting and they like seafood, somewhere nice but not stuffy',
  'spicy noodles, really hungry, nothing expensive',
  'somewhere to celebrate finishing exams with six people, lively, good cocktails and food',
  'healthy lunch, salad or grain bowl',
  'I want ramen',
];

module.exports = async (req, res) => {
  const n = Number((req.query || {}).n);
  const ask = ASKS[n];
  if (!ask) return res.status(400).json({ error: 'n must be 0 to 9' });
  const lat = 42.3655, lon = -71.1038; // Central Square
  const q = await llm.interpret(ask, 2);
  q.reachKm = 2;
  const one = async (mode) => {
    try {
      const found = await google.getCandidates({ lat, lon, q, ask, mode });
      const ranked = rank(found, { ...q, travel: 'walk', day: 1, minutes: 19 * 60, origin: { lat, lon }, picks: {} });
      return { google_first_5: found.slice(0, 5).map((r) => `${r.name} (${r.cuisine})`), found: found.length, eligible: ranked.eligibleCount, shown: ranked.top.map((x) => `${x.r.name} (${x.r.cuisine})`).sort() };
    } catch (e) { return { error: e.message }; }
  };
  const [A, B] = await Promise.all([one('full'), one('short')]);
  return res.status(200).json({ ask, cuisines: q.cuisines, B_search: google.queryText(q), A_own_words: A, B_model_rewrite: B });
};
