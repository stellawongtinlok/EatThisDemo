// TEMPORARY, for one evaluation run: runs a fixed list of requests through the real pipeline.
// GET /api/trial?n=0..19  Nothing is saved.
const recommend = require('./recommend');

const P = { central: [42.3655, -71.1038], backbay: [42.3503, -71.0810], kendall: [42.3625, -71.0862], harvard: [42.3736, -71.1190], seaport: [42.3519, -71.0446] };
// [ask, place, day (0 = Monday), minutes from midnight, travel, party]
const CASES = [
  ['quiet place for a first date, not loud, good wine', 'backbay', 4, 1170, 'walk', 2],
  ['nothing fancy, just a good burger and a beer', 'central', 2, 1140, 'walk', 2],
  ['best dim sum', 'kendall', 5, 690, 'drive', 4],
  ['vegetarian friendly dinner, my friend does not eat meat', 'harvard', 3, 1140, 'walk', 2],
  ['coffee and somewhere to work for two hours', 'kendall', 1, 600, 'walk', 1],
  ['late night food after a show', 'backbay', 5, 1380, 'walk', 2],
  ['birthday dinner for 8, lively, sharing plates', 'seaport', 5, 1170, 'walk', 8],
  ['tacos', 'central', 0, 780, 'walk', 2],
  ['somewhere impressive to take a client, steak or seafood, money no object', 'backbay', 2, 1140, 'drive', 3],
  ['brunch with bottomless mimosas', 'backbay', 6, 660, 'walk', 4],
  ['I am gluten free, need a safe place for dinner', 'harvard', 3, 1110, 'walk', 2],
  ['pho or any hot noodle soup, it is freezing', 'central', 1, 1140, 'drive', 1],
  ['Somewhere to eat', 'kendall', 2, 750, 'walk', 2],
  ['cheap eats under $15', 'harvard', 0, 780, 'walk', 1],
  ['romantic italian, candlelit, not a chain', 'backbay', 5, 1200, 'drive', 2],
  ['korean bbq for a group', 'central', 4, 1140, 'drive', 6],
  ['healthy but filling, not salad', 'kendall', 3, 750, 'walk', 1],
  ['oysters and a glass of champagne', 'seaport', 4, 1050, 'walk', 2],
  ['kid friendly, pizza, early dinner', 'harvard', 6, 1020, 'walk', 4],
  ['indian food within 1 mile', 'central', 2, 1170, 'walk', 2],
];

module.exports = async (req, res) => {
  const c = CASES[Number((req.query || {}).n)];
  if (!c) return res.status(400).json({ error: 'n must be 0 to 19' });
  const [ask, place, day, minutes, travel, party] = c;
  let out = null;
  const fake = { status() { return this; }, json(b) { out = b; return this; } };
  await recommend({ method: 'POST', body: { ask, day, minutes, lat: P[place][0], lon: P[place][1], area: place, party, travel, visitor: 'trial' } }, fake);
  if (!out || !out.results) return res.status(200).json({ ask, error: out });
  return res.status(200).json({
    ask, where: `${place}, ${travel}, day ${day}, ${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`,
    search: out.counts.search_text, used: out.counts.search_used, cuisines: out.interpreted.cuisines, tags: out.interpreted.tags,
    found: out.counts.considered, eligible: out.counts.eligible, dropped: out.counts.dropped, source: out.source, note: out.message,
    google_first_6: out.counts.labels.slice(0, 6),
    shown: out.results.map((r) => `${r.name} | ${r.cuisine} | ${r.distance_text} | ${r.price_text} | ${r.rating_text || 'no rating'}`),
  });
};
