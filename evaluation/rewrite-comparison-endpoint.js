// NOT DEPLOYED. Kept as a record of how the 30 Nov rewrite comparison was run. It was served from /api for the run, then removed.
// TEMPORARY, evaluation only: the same request searched two ways, everything else identical.
// A = the person's own words sent to Google. B = the language model's rewrite sent to Google.
// GET /api/compare?n=0..9  Nothing is saved.
const recommend = require('../api/recommend');
const P = { sloan: [42.3609, -71.0842], kendall: [42.3625, -71.0862], central: [42.3655, -71.1038], harvard: [42.3736, -71.119], backbay: [42.3496, -71.0776], northend: [42.3647, -71.0542] };
// [request, place, day (0 = Monday), minutes from midnight, travel, people]
const CASES = [
  ['I am meeting two classmates after lectures and we want dinner that we can share. Please find Lebanese food under $30 each before drinks; we do not want a takeaway counter.', 'central', 1, 1140, 'walk', 3],
  ['chinese food', 'sloan', 0, 1170, 'walk', 2],
  ['a quiet place for Thai food', 'central', 5, 1140, 'walk', 2],
  ['Good cocktail bar. not tacky. classy.', 'backbay', 4, 1020, 'drive', 2],
  ['dinner with two classmates, something to share, not too pricey', 'kendall', 2, 1140, 'walk', 3],
  ['My parents are visiting and one finds stairs difficult. We would like Portuguese fish dishes, with step-free entry and guaranteed parking right outside. Can you find somewhere with no wait?', 'backbay', 2, 1140, 'drive', 4],
  ['I want ramen', 'harvard', 3, 750, 'walk', 1],
  ['Pizza for six people, no chains and no burgers', 'northend', 3, 1080, 'walk', 6],
  ["I'm meeting two old friends I haven't seen in years. We want somewhere cosy where we can talk for hours, share a few plates and have some wine, nothing too fancy or loud", 'central', 1, 1140, 'walk', 3],
  ['brunch with bottomless mimosas', 'backbay', 6, 660, 'walk', 4],
];
const run = async (body) => { let out = null; const res = { status() { return this; }, json(b) { out = b; return this; } }; await recommend({ method: 'POST', body }, res); return out; };
const view = (o) => (!o || !o.results ? { error: o } : { request_read_by: o.model.interpret === 'ok' ? 'model' : `FALLBACK (${o.model.interpret})`, ms: o.ms, sent_to_google: o.counts.search_text, found: o.counts.considered, eligible: o.counts.eligible, source: o.source, note: o.message ? o.message.slice(0, 90) : null, shown: o.results.map((r) => `${r.name} (${r.cuisine})`).sort() });
module.exports = async (req, res) => {
  const c = CASES[Number((req.query || {}).n)];
  if (!c) return res.status(400).json({ error: 'n must be 0 to 9' });
  const [ask, place, day, minutes, travel, party] = c;
  const body = { ask, day, minutes, lat: P[place][0], lon: P[place][1], area: place, party, travel, visitor: 'TEST-COMPARE' };
  // One after the other, so the two runs do not compete for the language model.
  let a; let b;
  if ((req.query || {}).par) [a, b] = await Promise.all([run({ ...body, search_mode: 'own' }), run({ ...body, search_mode: 'rewrite' })]); // diagnostic: both at the same moment
  else { a = await run({ ...body, search_mode: 'own' }); b = await run({ ...body, search_mode: 'rewrite' }); }
  return res.status(200).json({ n: Number(req.query.n) + 1, A_own_words: view(a), B_model_rewrite: view(b) });
};
