// POST /api/feedback
// Body: { visitor, answer ("yes" | "maybe" | "no"), comment (optional) }
// Saves one optional answer to a single question, for the evaluation.
const memory = require('../lib/memory');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const answer = String(b.answer || '').toLowerCase();
  if (!['yes', 'maybe', 'no'].includes(answer)) return res.status(400).json({ error: 'Choose yes, maybe or no.' });
  const outcome = await memory.saveFeedback({
    visitor: String(b.visitor || '').slice(0, 64) || null,
    answer,
    comment: String(b.comment || '').slice(0, 300).trim() || null,
  });
  return res.status(200).json(outcome);
};
