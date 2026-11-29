// POST /api/choose
// Body: { request_id, choice (restaurant id or "none"), shown [ids in display order], ask, tags, area, party }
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
  const outcome = await memory.saveChoice({
    request_id: String(b.request_id),
    choice,
    shown,
    position: choice === 'none' ? null : shown.indexOf(choice) + 1,
    ask: String(b.ask || '').slice(0, 300),
    tags: Array.isArray(b.tags) ? b.tags.slice(0, 12).map(String) : [],
    area: String(b.area || '').slice(0, 60),
    party: Number(b.party) || null,
    at: new Date().toISOString(),
  });
  return res.status(200).json(outcome);
};
