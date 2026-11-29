// Code, not the language model, decides which three restaurants are shown.
const { statusAt, clock } = require('./hours');
const { km, walkMinutes } = require('./geo');

const MAX_KM = 2.0;          // about 1.25 miles in a straight line, roughly a 30 minute walk
const MIN_OPEN_MINUTES = 75; // enough time to sit down and eat before closing
const MAX_MEMORY_BOOST = 1.5;

function money(n) {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

function priceText(r) {
  if (r.price_kind === 'person') {
    if (r.mains_from != null && r.mains_to != null) return `About ${money(r.mains_from)} to ${money(r.mains_to)} a head`;
    if (r.mains_from != null) return `From about ${money(r.mains_from)} a head`;
    return r.price_level || 'Prices not listed';
  }
  if (r.mains_from != null && r.mains_to != null) return `Mains ${money(r.mains_from)} to ${money(r.mains_to)}`;
  if (r.set_from != null) return r.set_from === r.set_to ? `Set menu ${money(r.set_from)}` : `Set menu ${money(r.set_from)} to ${money(r.set_to)}`;
  return 'Prices not listed';
}

function cuisineMatches(r, wanted) {
  const c = r.cuisine.toLowerCase();
  return wanted.some((w) => c.includes(w.toLowerCase()));
}

function score(r, q, walk, picks) {
  const why = [];
  let s = 0;
  const text = `${r.cuisine} ${r.description}`.toLowerCase();

  if (q.cuisines.length && cuisineMatches(r, q.cuisines)) { s += 3; why.push(`${r.cuisine}, as asked`); }
  const hits = (q.keywords || []).filter((k) => text.includes(k));
  if (hits.length) { s += Math.min(2, hits.length); why.push(`Has ${hits.slice(0, 2).join(' and ')}`); }
  if (q.tags.includes('sharing') && /(shar|tapas|small plates|family-style|meze|mezze)/.test(text)) { s += 2; why.push('Made for sharing'); }
  if (q.tags.includes('brunch') && /brunch/.test(`${text} ${(r.hours_note || '').toLowerCase()}`)) { s += 2; why.push('Serves brunch'); }
  if (q.tags.includes('quick') && (/(cafe|burger|bakery)/.test(text) || (r.mains_from != null && r.mains_from <= 17))) { s += 1; why.push('Quick and casual'); }
  if (q.tags.includes('special') && (r.set_from != null || (r.mains_to != null && r.mains_to >= 50))) { s += 1; why.push('A step up for an occasion'); }

  if (q.budget === 'low') {
    if (r.mains_from != null && r.mains_from <= 20) { s += 1.5; why.push(r.price_kind === 'person' ? `From about ${money(r.mains_from)} a head` : `Mains from ${money(r.mains_from)}`); }
    else if (r.set_from != null || (r.mains_from != null && r.mains_from > 30)) { s -= 2; }
  }
  if (q.budget === 'high' && (r.set_from != null || (r.mains_to != null && r.mains_to >= 50))) { s += 1; }

  s -= walk / 15; // nearer is better
  if (walk <= 10) why.push(`${walk} min walk`);

  const people = picks[r.id] || 0;
  s += Math.min(MAX_MEMORY_BOOST, 0.5 * people);
  return { score: s, why, people };
}

// Returns up to `limit` eligible restaurants, best first, plus counts for the log.
function rank(candidates, q, limit = 3) {
  const eligible = [];
  const dropped = { closed: 0, closing_soon: 0, too_far: 0, hours_unknown: 0 };
  for (const r of candidates) {
    const d = km(q.origin, r);
    if (d > MAX_KM) { dropped.too_far += 1; continue; }
    const st = statusAt(r.hours, q.day, q.minutes);
    if (st.state === 'unknown') { dropped.hours_unknown += 1; continue; }
    if (st.state === 'closed') { dropped.closed += 1; continue; }
    if (st.closesIn < MIN_OPEN_MINUTES) { dropped.closing_soon += 1; continue; }
    const walk = walkMinutes(d);
    const sc = score(r, q, walk, q.picks || {});
    eligible.push({
      r, walk, ...sc,
      openText: `Open at ${clock(q.minutes)}. Closes ${clock(st.closesAt)}.`,
      priceText: priceText(r),
    });
  }
  eligible.sort((a, b) => b.score - a.score || a.walk - b.walk);
  return { top: eligible.slice(0, limit), eligibleCount: eligible.length, dropped };
}

module.exports = { rank, MAX_KM };
