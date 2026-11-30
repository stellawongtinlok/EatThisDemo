// Code, not the language model, decides which three restaurants are shown.
const { statusAt, clock } = require('./hours');
const { km, walkMinutes } = require('./geo');
const { CUISINE_WORDS } = require('./interpret');

const DRIVE_KM = 8.0;        // reach when driving or taking transit: about 5 miles.
const MAX_KM = 2.0;          // default reach: about 1.25 miles, roughly a 30 minute walk. A request can widen it.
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

// Does the restaurant serve a cuisine that was asked for? Google's labels are finer than ours
// ("Ramen", "Sushi", "Izakaya" for Japanese), so related words count as well.
const hasWord = (text, w) => new RegExp(`(^|[^a-z])${w.toLowerCase().replace(/[^a-z ]/g, '')}s?([^a-z]|$)`).test(text);
const names = (text, wanted) => wanted.some((w) => hasWord(text, w) || (CUISINE_WORDS[w] || []).some((word) => hasWord(text, word)));

// Evidence that a place serves a cuisine: Google's label and types, or the place's own name or
// Google's description naming it ("Anatolia Kebab House ... Turkish and Mediterranean food").
// Requiring the label alone rejected valid places, because Google files many cuisines under
// broad labels such as "Mediterranean" or "Restaurant".
// A kind of place (bar, cafe) is judged on label and types only: "dining room and bar" in a
// description does not make a restaurant a bar.
const KIND = ['Bar or pub', 'Cafe'];
function cuisineMatches(r, wanted) {
  const labels = `${r.cuisine} ${r.types || ''}`.toLowerCase();
  const all = `${labels} ${r.name} ${r.description || ''}`.toLowerCase();
  return names(labels, wanted) || names(all, wanted.filter((w) => !KIND.includes(w)));
}

// Things a person may ask for that Google states as yes or no for a place.
// [attribute, how the request asks for it, wording for the card]
const WANTS = [
  ['servesVegetarianFood', /\b(vegetarian|vegan|veggie|does not eat meat|doesn'?t eat meat|no meat)\b/, 'serves vegetarian food'],
  ['outdoorSeating', /\b(outdoor|outside|patio|terrace|al fresco)\b/, 'has outdoor seating'],
  ['goodForChildren', /\b(kids?|child(ren)?|family[- ]friendly|toddler)\b/, 'is good for children'],
  ['servesBrunch', /\bbrunch\b/, 'serves brunch'],
  ['servesWine', /\bwine\b/, 'serves wine'],
  ['servesBeer', /\bbeers?\b/, 'serves beer'],
  ['servesCocktails', /\bcocktails?\b/, 'serves cocktails'],
  ['liveMusic', /\blive (music|band)/, 'has live music'],
  ['goodForWatchingSports', /\b(watch (the )?(game|match|sports?))\b/, 'is good for watching sports'],
  ['reservable', /\b(reserv|book a table|booking)/, 'takes reservations'],
];
// Which of those this request asks for. Read from the person's own words by code; a wish stated in the negative does not count.
function wantedAttrs(q) {
  const said = String(q.said || '').toLowerCase();
  const out = WANTS.filter(([k, re]) => { const m = said.match(re); return m && !/\b(no|not|without|avoid|don'?t|do not)\b[^.;,!?]{0,25}$/.test(said.slice(0, m.index)); }).map(([k, , label]) => [k, label]);
  if ((q.party || 0) >= 6 || (q.tags || []).includes('group')) out.push(['goodForGroups', 'is good for groups']);
  return out;
}

// Known conflicting evidence. "Unknown" is not a conflict; a listing that says the opposite is.
const LOUD = /(live music|live bands?|rock (venue|club|music)|\bbands\b|night ?club|\bdj\b|karaoke|sports (bar|tavern|tv)|sports on tv|\btvs\b|dance (floor|club)|rowdy|raucous|\bloud\b|lively|bustling|party)/;
function conflictsWith(r, q) {
  const text = `${r.name} ${r.cuisine} ${r.types || ''} ${r.description || ''}`.toLowerCase().replace(/_/g, ' ');
  const found = [];
  // "chains" must also catch "chain": compare on the singular.
  for (const a of q.avoid || []) if (hasWord(text, a) || hasWord(text, a.replace(/s$/, ''))) found.push(`listing mentions ${a}`);
  if (q.wantsQuiet && LOUD.test(text)) found.push('listing suggests it is loud');
  const a = r.attrs || {};
  if (q.wantsQuiet && !found.length && (a.liveMusic === true || a.goodForWatchingSports === true)) found.push('Google lists live music or sport on screen');
  if ((q.avoid || []).some((x) => /sports? bar/.test(x)) && a.goodForWatchingSports === true && !found.some((f) => /sports/.test(f))) found.push('Google lists it as good for watching sports');
  // Asked for something Google says this place does not have.
  for (const [k, label] of wantedAttrs(q)) if (a[k] === false) found.push(`Google says it does not: ${label}`);
  if (q.budgetCap && r.price_kind === 'person' && r.mains_from != null && r.mains_from > q.budgetCap) found.push('price range starts above the budget');
  return found;
}

// Is the restaurant's own label the cuisine that was asked for? Only then may a card say "as asked".
function labelMatches(r, wanted) {
  return names(r.cuisine.toLowerCase(), wanted);
}

// "Cheap" needs evidence about a whole meal, not just the lowest figure.
// Google gives a per-person range, so the top of the range must be modest.
// The sample set gives main-dish prices, so the cheapest main is used. Unknown prices score nothing either way.
function priceFit(r) {
  if (r.price_kind === 'person') {
    if (r.price_level === '$' || (r.mains_to != null && r.mains_to <= 20)) return 'low';
    if (r.price_level === '$$$' || r.price_level === '$$$$' || (r.mains_from != null && r.mains_from >= 40)) return 'high';
    return r.mains_from != null || r.price_level ? 'mid' : 'unknown';
  }
  if (r.set_from != null || (r.mains_from != null && r.mains_from > 30)) return 'high';
  if (r.mains_from != null && r.mains_from <= 20) return 'low';
  return r.mains_from != null ? 'mid' : 'unknown';
}

function score(r, q, walk, picks, share) {
  const why = [];
  let s = 0;
  const text = `${r.name} ${r.cuisine} ${r.types || ''} ${r.description}`.toLowerCase();
  const conflicts = conflictsWith(r, q);

  // Live results arrive in Google's order of relevance to the search phrase; the sample set is matched on cuisine.
  if (r.relevance != null) s += 3 * r.relevance;
  // An explicit cuisine request is checked directly. A clear mismatch is penalised and gets no help from the memory.
  const cuisineAsked = q.cuisines.length > 0;
  const cuisineOk = cuisineAsked && cuisineMatches(r, q.cuisines);
  if (cuisineOk) { if (r.relevance == null) s += 3; if (labelMatches(r, q.cuisines)) { s += 2; why.push(`${r.cuisine}, as asked`); } }
  if (cuisineAsked && !cuisineOk) s -= 2;
  // A kind of place asked for alongside a food ("steak at a bar"), judged on Google's label and types.
  // Places that have the food AND are that kind of place come before every place that only has the food:
  // the bonus is larger than any other score can make up. Food-only places fill the list only when
  // fewer than three places are both.
  if (cuisineOk && (q.kindPreferred || []).length && names(`${r.cuisine} ${r.types || ''}`.toLowerCase().replace(/_/g, ' '), q.kindPreferred)) {
    s += 20; why.push(q.kindPreferred.includes('Bar or pub') ? 'Google lists it as a bar' : 'Google lists it as a cafe');
  }
  // A named dish found in the text is some evidence; its absence from a short description means little.
  const hits = (q.keywords || []).filter((k) => text.includes(k));
  if (hits.length) { s += Math.min(3, 1.5 * hits.length); why.push(`Listing mentions ${hits.slice(0, 2).join(' and ')}`); }
  // Ratings count once enough people have rated, and count more when the request is about quality.
  if (r.rating != null && r.rating_count >= 50) {
    const wantsQuality = q.tags.includes('special') || q.budget === 'high';
    s += (r.rating - 4.2) * (wantsQuality ? 4 : 1.5);
    if (r.rating >= 4.6 && r.rating_count >= 200) why.push('Highly rated on Google Maps');
  }
  // Something asked for that Google confirms for this place.
  const confirmed = wantedAttrs(q).filter(([k]) => (r.attrs || {})[k] === true).map(([, label]) => label);
  if (confirmed.length) { s += Math.min(2, confirmed.length); why.push(`Google says it ${confirmed.slice(0, 2).join(' and ')}`); }
  if (q.tags.includes('sharing') && /(shar|tapas|small plates|family-style|meze|mezze)/.test(text)) { s += 2; why.push('Made for sharing'); }
  if (q.tags.includes('brunch') && /brunch/.test(`${text} ${(r.hours_note || '').toLowerCase()}`)) { s += 2; why.push('Serves brunch'); }
  if (q.tags.includes('quick') && (/(cafe|burger|bakery)/.test(text) || (r.mains_from != null && r.mains_from <= 17))) { s += 1; why.push('Quick and casual'); }
  if (q.tags.includes('special') && (r.set_from != null || (r.mains_to != null && r.mains_to >= 50))) { s += 1; why.push('A step up for an occasion'); }

  const fit = priceFit(r);
  if (q.budget === 'low') {
    if (fit === 'low') { s += 1.5; why.push(r.price_kind === 'person' ? 'At the low end on price' : `Mains from ${money(r.mains_from)}`); }
    else if (fit === 'high') { s -= 2; }
  }
  if (q.budget === 'high' && (fit === 'high' || (r.mains_to != null && r.mains_to >= 50))) { s += 1; }
  // A stated amount: a range that sits wholly inside it is evidence for; a range that only overlaps it, or an unknown price, is neither.
  if (q.budgetCap && r.price_kind === 'person' && r.mains_to != null && r.mains_to <= q.budgetCap) { s += 1.5; why.push('Google\'s price range fits the budget'); }
  // Known conflicting evidence outweighs everything else a place has going for it.
  if (conflicts.length) s -= 4 * conflicts.length;

  s -= 2.2 * share; // nearer is better; share is distance as a fraction of how far they will go
  if (walk <= 10 && q.travel !== 'drive') why.push(`${walk} min walk`);

  const people = picks[r.id] || 0;
  // Earlier picks can lift a place that already fits. They cannot make up for a wrong cuisine or a known conflict.
  const boost = (cuisineAsked && !cuisineOk) || conflicts.length ? 0 : Math.min(MAX_MEMORY_BOOST, 0.5 * people);
  s += boost;
  return { score: s, why, people, boost, cuisineOk, conflicts, confirmed };
}

// Returns up to `limit` eligible restaurants, best first, plus counts for the log.
function rank(candidates, q, limit = 3) {
  const eligible = [];
  const dropped = { closed: 0, closing_soon: 0, too_far: 0, hours_unknown: 0, other_cuisine: 0 };
  const maxKm = q.reachKm || q.radiusKm || MAX_KM;
  for (const r of candidates) {
    const d = km(q.origin, r);
    if (d > maxKm) { dropped.too_far += 1; continue; }
    const st = statusAt(r.hours, q.day, q.minutes);
    if (st.state === 'unknown') { dropped.hours_unknown += 1; continue; }
    if (st.state === 'closed') { dropped.closed += 1; continue; }
    if (st.closesIn < MIN_OPEN_MINUTES) { dropped.closing_soon += 1; continue; }
    const walk = walkMinutes(d);
    const sc = score(r, q, walk, q.picks || {}, d / maxKm);
    const miles = d / 1.609;
    eligible.push({
      r, walk, ...sc,
      distanceText: q.travel !== 'drive' && walk <= 35 ? `About a ${walk} min walk` : `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} miles`,
      ratingText: r.rating != null && r.rating_count >= 50 ? `${r.rating.toFixed(1)} on Google Maps` : null,
      openText: `Open at ${clock(q.minutes)}. Closes ${clock(st.closesAt)}.`,
      priceText: priceText(r),
    });
  }
  // When a cuisine was asked for, places of another cuisine are not used to fill the list.
  // If nothing of that cuisine is open and close by, the nearest alternatives are shown and labelled as such.
  let cuisineMissing = false;
  let cuisineMatches = null; // how many open, in-range places have evidence of the cuisine asked for
  if (q.cuisines.length) {
    const matching = eligible.filter((x) => x.cuisineOk);
    cuisineMatches = matching.length;
    if (matching.length) { dropped.other_cuisine = eligible.length - matching.length; eligible.length = 0; eligible.push(...matching); }
    else if (eligible.length) cuisineMissing = true;
  }
  // A place with known conflicting evidence is shown only if there are not three places without one.
  const clean = eligible.filter((x) => x.conflicts.length === 0);
  const conflicted = eligible.length - clean.length;
  if (clean.length >= limit) { eligible.length = 0; eligible.push(...clean); }
  eligible.sort((a, b) => (a.conflicts.length - b.conflicts.length) || b.score - a.score || a.walk - b.walk);
  // One branch per chain: three branches of the same cafe are not three choices.
  const brand = (r) => r.name.toLowerCase().split(/ - | \(|,| @| \| /)[0].replace(/\b(kendall|central|harvard|davis|inman|porter) square\b|\b(back bay|seaport|north end|cambridge|boston|somerville|brookline)\b/g, '').replace(/\s+/g, ' ').trim() || r.name.toLowerCase();
  const seenBrands = new Set();
  const unique = eligible.filter((x) => { const k = brand(x.r); if (seenBrands.has(k)) return false; seenBrands.add(k); return true; });
  eligible.length = 0; eligible.push(...unique);
  const top = eligible.slice(0, limit);
  // For the evaluation: would the three shown have been different without the memory?
  const without = eligible.slice().sort((a, b) => (a.conflicts.length - b.conflicts.length) || (b.score - b.boost) - (a.score - a.boost) || a.walk - b.walk).slice(0, limit).map((x) => x.r.id);
  const memoryChanged = top.some((x) => !without.includes(x.r.id));
  const memoryHits = eligible.filter((x) => x.people > 0).length;
  return { top, eligibleCount: eligible.length, dropped, memoryChanged, memoryHits, withoutMemory: without, cuisineMissing, cuisineMatches, conflicts: conflicted };
}

module.exports = { rank, MAX_KM, DRIVE_KM };
