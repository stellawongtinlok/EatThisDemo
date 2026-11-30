// POST /api/reasons
// Body: { ask, items: [{ id, facts }], signature, diag, diag_signature }
// Writes one short reason per restaurant. Called by the page after the cards
// are already on screen, so the slowest step no longer delays the results.
// It also saves the technical record of the search (see lib/memory.js saveSearchLog).
const llm = require('../lib/llm');
const memory = require('../lib/memory');
const { matches } = require('../lib/sign');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const ask = String(b.ask || '').slice(0, 300);
  const items = Array.isArray(b.items) ? b.items.slice(0, 3).map((it) => ({ id: String(it.id || ''), facts: String(it.facts || '').slice(0, 800) })) : [];
  if (!items.length) return res.status(400).json({ error: 'Nothing to describe.' });
  // Only facts that this server produced for this request are accepted.
  if (!matches(JSON.stringify([ask, items]), b.signature)) return res.status(400).json({ error: 'Unknown search.' });
  // The technical record is accepted only if this server wrote it.
  let diag = null;
  if (typeof b.diag === 'string' && matches(b.diag, b.diag_signature)) { try { diag = JSON.parse(b.diag); } catch (e) { diag = null; } }
  const log = (extra) => (diag ? memory.saveSearchLog({ ...diag, ...extra }) : Promise.resolve(false));
  if (!llm.available()) { await log({ reasons_status: 'off' }); return res.status(200).json({ reasons: items.map((it) => ({ id: it.id, reason: null })), status: 'off' }); }
  const t0 = Date.now();
  try {
    const written = await llm.reasons(ask, items);
    const status = written.every(Boolean) ? 'ok' : 'partial';
    await log({ reasons_status: status, reasons_ms: Date.now() - t0 });
    return res.status(200).json({ reasons: items.map((it, i) => ({ id: it.id, reason: written[i] })), status });
  } catch (e) {
    await log({ reasons_status: 'fallback', reasons_error: `${e.message}${e.detail ? `: ${e.detail}` : ''}`.slice(0, 260), reasons_ms: Date.now() - t0 });
    return res.status(200).json({ reasons: items.map((it) => ({ id: it.id, reason: null })), status: `fallback (${e.message})` });
  }
};
