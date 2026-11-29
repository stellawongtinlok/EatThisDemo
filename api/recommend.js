// POST /api/recommend
// Body: { ask, day (0 = Monday), minutes (from midnight), lat, lon, area, party }
// Returns up to three restaurants in shuffled order.
const crypto = require('crypto');
const { interpret } = require('../lib/interpret');
const { rank } = require('../lib/rank');
const memory = require('../lib/memory');
const source = require('../lib/sources/sample');
const llm = require('../lib/llm');

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const ask = String(b.ask || '').slice(0, 300).trim();
  const day = Number(b.day);
  const minutes = Number(b.minutes);
  const lat = Number(b.lat);
  const lon = Number(b.lon);
  const party = Math.min(20, Math.max(1, Number(b.party) || 2));
  if (!ask) return res.status(400).json({ error: 'Tell us what you are in the mood for.' });
  if (!(day >= 0 && day <= 6) || !(minutes >= 0 && minutes < 1440)) return res.status(400).json({ error: 'Pick a day and time.' });
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return res.status(400).json({ error: 'Pick where to search.' });

  const started = Date.now();
  // Read the request with the language model; fall back to keywords if it is unavailable.
  const model = { used: llm.available() ? llm.MODEL : null, interpret: 'off', reasons: 'off' };
  let q = interpret(ask, party);
  if (llm.available()) {
    try { q = await llm.interpret(ask, party); model.interpret = 'ok'; }
    catch (e) { model.interpret = `fallback (${e.message})`; }
  }
  const visitor = String(b.visitor || '').slice(0, 64) || null;
  const [remembered, candidates] = await Promise.all([memory.picksForTags(q, visitor), source.getCandidates({ lat, lon })]);
  const picks = remembered.picks;
  model.memory = remembered.status;
  const ranked = rank(candidates, { ...q, day, minutes, origin: { lat, lon }, picks });

  // Ask the model for one reason per chosen restaurant, from that restaurant's facts only.
  let written = ranked.top.map(() => null);
  if (llm.available() && ranked.top.length) {
    try {
      // Tell the model where each one sits on price among the three, so it can be honest about cost.
      const floor = (x) => (x.r.mains_from != null ? x.r.mains_from : x.r.set_from != null ? x.r.set_from : null);
      const known = ranked.top.map(floor).filter((v) => v != null);
      const costMatters = q.budget !== null || q.tags.includes('special');
      const level = (x) => {
        const v = floor(x);
        if (!costMatters || v == null || known.length < 2 || Math.max(...known) === Math.min(...known)) return null;
        if (v === Math.min(...known)) return 'Price among these three: lowest';
        if (v === Math.max(...known)) return 'Price among these three: highest';
        return 'Price among these three: middle';
      };
      written = await llm.reasons(ask, ranked.top.map((x) => ({
        facts: [`Food: ${x.r.cuisine}`, `About: ${x.r.description}`, level(x), x.why.length ? `Matches: ${x.why.join('; ')}` : null].filter(Boolean).join('\n'),
      })));
      model.reasons = written.every(Boolean) ? 'ok' : 'partial';
    } catch (e) { model.reasons = `fallback (${e.message})`; }
  }
  ranked.top.forEach((x, i) => { x.reason = written[i]; });

  const results = shuffle(ranked.top).map((x) => ({
    id: x.r.id,
    name: x.r.name,
    cuisine: x.r.cuisine,
    description: x.r.description,
    reason: x.reason || null,
    why: x.why,
    walk_min: x.walk,
    price_text: x.priceText,
    open_text: x.openText,
    address: `${x.r.address}, ${x.r.town}`,
    photo: x.r.photo,
    website: x.r.website,
    maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${x.r.name} ${x.r.address} ${x.r.town}`)}`,
    picked_by: x.people,
  }));

  let message = null;
  if (results.length === 0) message = 'Nothing open and close by for that time. Try another area or time.';
  else if (results.length < 3) message = `Only ${results.length} fit. We would rather show fewer than pad the list.`;

  return res.status(200).json({
    request_id: crypto.randomUUID(),
    source: source.name,
    source_note: source.note,
    interpreted: { cuisines: q.cuisines, tags: q.tags, budget: q.budget, keywords: q.keywords, method: q.method },
    model,
    results,
    shown: results.map((r) => r.id),
    memory_on: remembered.status === 'ok',
    counts: { considered: candidates.length, eligible: ranked.eligibleCount, dropped: ranked.dropped },
    ms: Date.now() - started,
    message,
  });
};
