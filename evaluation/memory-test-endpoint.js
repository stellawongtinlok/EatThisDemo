// NOT DEPLOYED. Kept as a record of how the 29 Nov checks were run. It was served from /api for the run, then removed.
// TEMPORARY memory test. Every record it writes has a visitor code starting "TEST-MEM-" and area "TEST",
// and step 5 deletes exactly those records. GET /api/memtest?step=1..5[&target=<place id>]
const crypto = require('crypto');
const recommend = require('../api/recommend');
const choose = require('../api/choose');

const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const BASE = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const V = (x) => `TEST-MEM-${x}`;
const ASK = 'ethiopian food, injera to share';
const WHERE = { lat: 42.3736, lon: -71.119, area: 'TEST', party: 2, travel: 'drive' }; // Harvard Square, driving
const run = async (handler, body) => { let out = null; const res = { status() { return this; }, json(b) { out = b; return this; } }; await handler({ method: 'POST', body }, res); return out; };
const rec = (visitor, extra = {}) => run(recommend, { ask: ASK, day: 5, minutes: 18 * 60, ...WHERE, visitor: V(visitor), ...extra });
const vote = (visitor, r, choice) => run(choose, { request_id: crypto.randomUUID(), visitor: V(visitor), choice, shown: choice === 'none' || r.shown.includes(choice) ? r.shown : [choice], ask: ASK, tags: r.interpreted.tags, cuisines: r.interpreted.cuisines, area: 'TEST', party: 2, day: 5, minutes: 1080, source: r.source, memory_on: r.memory_on, memory_changed: r.memory_changed, memory_hits: r.memory_hits });
const wipe = async () => {
  const resp = await fetch(`${BASE}/rest/v1/picks?visitor=like.TEST-MEM-*`, { method: 'DELETE', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Prefer: 'return=representation' } });
  const rows = resp.ok ? await resp.json() : [];
  return { ok: resp.ok, deleted: rows.length, only_test_rows: rows.every((x) => String(x.visitor).startsWith('TEST-MEM-')) };
};
const view = (r, target) => ({
  signature: { cuisines: r.interpreted.cuisines, tags: r.interpreted.tags }, memory: r.model.memory, memory_hits: r.memory_hits, memory_changed: r.memory_changed,
  shown: r.results.map((x) => `${x.name} [picked by ${x.picked_by}]`), target_shown: r.shown.includes(target), target_picked_by: (r.results.find((x) => x.id === target) || {}).picked_by,
});

module.exports = async (req, res) => {
  const step = Number((req.query || {}).step);
  const target = String((req.query || {}).target || '');
  if (target && !/^[A-Za-z0-9_-]{10,80}$/.test(target)) return res.status(400).json({ error: 'bad target' });
  if (!BASE || !KEY) return res.status(200).json({ error: 'storage not connected' });
  if (step === 1) {
    const cleared = await wipe();
    const r = await rec('A');
    if (!r.results.length) return res.status(200).json({ step, cleared, error: 'no results', note: r.message });
    const t = r.shown[r.shown.length - 1]; // the last of the three shown
    const votes = [];
    for (let i = 0; i < 4; i += 1) votes.push((await vote('A', r, t)).saved); // one browser votes four times
    return res.status(200).json({ step, cleared, before: view(r, t), target: t, target_name: r.results.find((x) => x.id === t).name, four_votes_from_A_saved: votes });
  }
  if (step === 2) {
    const asB = await rec('B'); const asA = await rec('A');
    return res.status(200).json({ step, expect: 'B sees picked by 1 (four votes, one browser). A sees 0 (own picks never count).', seen_by_B: view(asB, target), seen_by_A: view(asA, target) });
  }
  if (step === 3) {
    const r = await rec('B');
    const saved = [(await vote('B', r, target)).saved, (await vote('C', { ...r }, target)).saved, (await vote('C', r, 'none')).saved];
    const asD = await rec('D');
    return res.status(200).json({ step, expect: 'D sees picked by 3 (A, B, C). The "none" from C adds nothing.', votes_saved: saved, seen_by_D: view(asD, target) });
  }
  if (step === 4) {
    const other = await run(recommend, { ask: 'coffee shop to work in', day: 5, minutes: 10 * 60, ...WHERE, visitor: V('D') });
    const shut = await rec('D', { minutes: 4 * 60 });
    return res.status(200).json({ step, expect: 'Unrelated ask: no memory hits. Same ask at 4 am: target not shown although three people picked it.', unrelated: view(other, target), at_4am: view(shut, target), at_4am_note: shut.message });
  }
  if (step === 5) return res.status(200).json({ step, cleanup: await wipe() });
  return res.status(400).json({ error: 'step must be 1 to 5' });
};
