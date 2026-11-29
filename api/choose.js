// POST /api/choose
// Body: { request_id, visitor, choice (restaurant id or "none"), shown [ids in display order], ask, tags, cuisines, area, party, day, minutes }
// Records which of the shown restaurants was picked. No name or precise location is stored.
const memory = require('../lib/memory');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const shown = Array.isArray(b.shown) ? b.shown.slice(0, 3).map(String) : [];
  const choice = String(b.choice || '');
  if (!b.request_id || !(choice === 'none' || shown.includes(choice))) {
    return res.status(400).json({ error: 'Unknown choice.' });
  }
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(String(b.request_id))) return res.status(400).json({ error: 'Unknown search.' });
  const words = (v, max) => (Array.isArray(v) ? v.slice(0, max).map((x) => String(x).slice(0, 40)) : []);
  const whole = (v, lo, hi) => (Number.isInteger(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
  const outcome = await memory.saveChoice({
    request_id: String(b.request_id),
    visitor: String(b.visitor || '').slice(0, 64) || null,
    ask: String(b.ask || '').slice(0, 300),
    tags: words(b.tags, 12),
    cuisines: words(b.cuisines, 6),
    area: String(b.area || '').slice(0, 60) || null,
    party: whole(b.party, 1, 20),
    day: whole(b.day, 0, 6),
    minutes: whole(b.minutes, 0, 1439),
    shown,
    choice,
    position: choice === 'none' ? null : shown.indexOf(choice) + 1,
    source: String(b.source || '').slice(0, 20) || null,
    memory_on: Boolean(b.memory_on),
    memory_changed: Boolean(b.memory_changed),
    memory_hits: whole(b.memory_hits, 0, 20),
  });
  return res.status(200).json(outcome);
};
