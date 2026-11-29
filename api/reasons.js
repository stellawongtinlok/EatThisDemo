// POST /api/reasons
// Body: { ask, items: [{ id, facts }], signature }
// Writes one short reason per restaurant. Called by the page after the cards
// are already on screen, so the slowest step no longer delays the results.
const llm = require('../lib/llm');
const { matches } = require('../lib/sign');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const ask = String(b.ask || '').slice(0, 300);
  const items = Array.isArray(b.items) ? b.items.slice(0, 3).map((it) => ({ id: String(it.id || ''), facts: String(it.facts || '').slice(0, 800) })) : [];
  if (!items.length) return res.status(400).json({ error: 'Nothing to describe.' });
  // Only facts that this server produced for this request are accepted.
  if (!matches(JSON.stringify([ask, items]), b.signature)) return res.status(400).json({ error: 'Unknown search.' });
  if (!llm.available()) return res.status(200).json({ reasons: items.map((it) => ({ id: it.id, reason: null })), status: 'off' });
  try {
    const written = await llm.reasons(ask, items);
    return res.status(200).json({ reasons: items.map((it, i) => ({ id: it.id, reason: written[i] })), status: written.every(Boolean) ? 'ok' : 'partial' });
  } catch (e) {
    return res.status(200).json({ reasons: items.map((it) => ({ id: it.id, reason: null })), status: `fallback (${e.message})` });
  }
};
