// Shared choice memory: what earlier users picked for similar requests.
// Picks live in one database table (Supabase), reached over its REST interface.
// If the database is not configured or is slow, the app carries on without
// memory: no boosts are applied and nothing is saved.
const TABLE = 'picks';
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const BASE = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');

function available() {
  return Boolean(BASE && KEY);
}

async function call(path, options, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(`${BASE}/rest/v1/${path}`, {
      ...options,
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

// The "signature" of a request: its cuisines and tags together.
function signature(q) {
  return [...new Set([...(q.cuisines || []).map((c) => `cuisine:${c}`), ...(q.tags || []).map((t) => `tag:${t}`)])];
}

// Two requests are similar when they share at least two signature items.
// A request with a single item matches on that item only if it is a cuisine, or if the
// earlier request had exactly the same single item. Otherwise one broad tag ("group", added
// for any party of four or more) would link every large party's pick to unrelated requests.
function similar(mine, theirs) {
  if (mine.length === 0) return false;
  const shared = mine.filter((x) => theirs.includes(x)).length;
  if (mine.length >= 2) return shared >= 2;
  if (shared === 0) return false;
  return mine[0].startsWith('cuisine:') || theirs.length === 1;
}

function list(values) {
  return `{${values.map((v) => `"${String(v).replace(/["\\]/g, '')}"`).join(',')}}`;
}

// Returns { picks: { [restaurantId]: number of different people }, status }.
// The current visitor's own earlier picks are left out.
async function picksForTags(q, visitor) {
  if (!available()) return { picks: {}, status: 'off' };
  const mine = signature(q);
  if (mine.length === 0) return { picks: {}, status: 'nothing to match' };
  const filters = [];
  if ((q.tags || []).length) filters.push(`tags.ov.${list(q.tags)}`);
  if ((q.cuisines || []).length) filters.push(`cuisines.ov.${list(q.cuisines)}`);
  const query = `${TABLE}?select=choice,visitor,tags,cuisines&choice=neq.none&or=(${encodeURIComponent(filters.join(','))})&order=created_at.desc&limit=500`;
  try {
    const resp = await call(query, { method: 'GET' }, 1500);
    if (!resp.ok) return { picks: {}, status: `fallback (http_${resp.status})` };
    const rows = await resp.json();
    const people = {};
    rows.forEach((row, i) => {
      if (visitor && row.visitor === visitor) return;
      const theirs = signature(row);
      if (!similar(mine, theirs)) return;
      if (!people[row.choice]) people[row.choice] = new Set();
      people[row.choice].add(row.visitor || 'unknown');
    });
    const picks = {};
    Object.keys(people).forEach((id) => { picks[id] = people[id].size; });
    return { picks, status: 'ok' };
  } catch (e) {
    return { picks: {}, status: `fallback (${e.name === 'AbortError' ? 'timeout' : 'error'})` };
  }
}

async function saveChoice(record) {
  if (!available()) return { saved: false, reason: 'Storage is not connected.' };
  try {
    let resp = await call(TABLE, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(record) }, 2500);
    if (resp.status === 400) {
      // The table may not have the newer evaluation columns yet. Save the pick without them rather than lose it.
      const { memory_changed, memory_hits, ...basic } = record;
      resp = await call(TABLE, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(basic) }, 2500);
    }
    if (resp.ok) return { saved: true };
    if (resp.status === 409) return { saved: false, reason: 'A pick for this search was already saved.' };
    return { saved: false, reason: `Storage refused the pick (${resp.status}).` };
  } catch (e) {
    return { saved: false, reason: 'Storage did not answer in time.' };
  }
}

// One optional answer per browser to "would you pick one of these without searching again?" (until 30 Nov: "would you use this instead of searching Google Maps?")
async function saveFeedback(record) {
  if (!available()) return { saved: false, reason: 'Storage is not connected.' };
  try {
    const resp = await call('feedback', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(record) }, 2500);
    return resp.ok ? { saved: true } : { saved: false, reason: `Storage refused the answer (${resp.status}).` };
  } catch (e) {
    return { saved: false, reason: 'Storage did not answer in time.' };
  }
}

// One technical row per search: which model, whether it answered, how long things took.
// No request text and no browser code. Failing to save must never affect the person using the app.
async function saveSearchLog(record) {
  if (!available()) return false;
  try { const resp = await call('search_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(record) }, 1500); return resp.ok; }
  catch (e) { return false; }
}

module.exports = { available, picksForTags, saveChoice, saveFeedback, saveSearchLog, signature, similar };
