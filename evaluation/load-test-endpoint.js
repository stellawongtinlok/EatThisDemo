// NOT DEPLOYED. Kept as a record of how the 30 Nov reliability check was run. It was served from /api for the run, then removed.
// TEMPORARY reliability check: K complete searches (request reading, Google, then reasons) started at the same moment.
// GET /api/loadtest?k=1..10  Every record it causes is labelled 'test'.
const recommend = require('../api/recommend');
const reasons = require('../api/reasons');
const ASKS = ['chinese food', 'I want ramen', 'a quiet place for Thai food', 'tacos', 'brunch with bottomless mimosas', 'pizza for six people', 'good cocktail bar', 'spanish paella for a birthday', 'indian curry and rice', 'sushi date night'];
const run = async (handler, body) => { let out = null; const res = { status() { return this; }, json(b) { out = b; return this; } }; await handler({ method: 'POST', body }, res); return out; };
module.exports = async (req, res) => {
  const k = Math.min(10, Math.max(1, Number((req.query || {}).k) || 1));
  const started = Date.now();
  const one = async (i) => {
    const t0 = Date.now();
    const r = await run(recommend, { ask: ASKS[i], day: 2, minutes: 19 * 60, lat: 42.3655, lon: -71.1038, area: 'TEST', party: 2, travel: 'walk', visitor: 'TEST-LOAD' });
    const cardsMs = Date.now() - t0;
    let rs = null;
    if (r.reasons_for) rs = await run(reasons, r.reasons_for);
    return { ask: ASKS[i], read_by: r.model.interpret, read_error: r.model.read_error || null, read_ms: r.model.read_ms, cards_ms: cardsMs, data: r.model.data, shown: r.results.length, note: r.message ? r.message.slice(0, 60) : null, reasons: rs ? rs.status : 'none', all_ms: Date.now() - t0 };
  };
  const out = await Promise.all(Array.from({ length: k }, (_, i) => one(i)));
  return res.status(200).json({ at_once: k, wall_ms: Date.now() - started, model_read: out.filter((x) => x.read_by === 'ok').length, fallback: out.filter((x) => x.read_by !== 'ok').length, reasons_ok: out.filter((x) => x.reasons === 'ok' || x.reasons === 'partial').length, calls: out });
};
