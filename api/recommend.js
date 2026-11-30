// POST /api/recommend
// Body: { ask, day (0 = Monday), minutes (from midnight), lat, lon, area, party }
// Returns up to three restaurants in shuffled order.
const crypto = require('crypto');
const { interpret, CUISINE_WORDS } = require('../lib/interpret');
const { rank, MAX_KM, DRIVE_KM } = require('../lib/rank');
const memory = require('../lib/memory');
const sample = require('../lib/sources/sample');
const google = require('../lib/sources/google');
const llm = require('../lib/llm');
const { sign } = require('../lib/sign');

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const ask = String(b.ask || '').slice(0, 300).trim();
  const day = Number(b.day);
  const minutes = Number(b.minutes);
  let lat = Number(b.lat);
  let lon = Number(b.lon);
  const placeText = String(b.place_text || '').slice(0, 80).trim();
  let placeName = null;
  const party = Math.min(20, Math.max(1, Number(b.party) || 2));
  const travel = b.travel === 'drive' ? 'drive' : 'walk';
  // Evaluation only: send Google just the person's own words, or just the model's rewrite. Normal use sends neither value.
  const searchMode = b.search_mode === 'own' || b.search_mode === 'rewrite' ? b.search_mode : undefined;
  if (!ask) return res.status(400).json({ error: 'Tell us what you are in the mood for.' });
  if (!(day >= 0 && day <= 6) || !(minutes >= 0 && minutes < 1440)) return res.status(400).json({ error: 'Pick a day and time.' });
  // A typed place is looked up first.
  if (placeText) {
    if (!google.available()) return res.status(400).json({ error: 'Typing a place is not available right now. Pick an area from the list.' });
    try {
      const found = await google.findPlace(placeText);
      if (!found) return res.status(400).json({ error: `We could not find "${placeText}". Try a neighbourhood or a landmark.` });
      lat = found.lat; lon = found.lon; placeName = found.name;
    } catch (e) {
      return res.status(400).json({ error: 'We could not look that place up just now. Pick an area from the list.' });
    }
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return res.status(400).json({ error: 'Pick where to search.' });

  const started = Date.now();
  // Read the request with the language model; fall back to keywords if it is unavailable.
  // Evaluation only: read the request with a named model. Normal use sends no value and gets the default.
  const readModel = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'].includes(b.read_model) ? b.read_model : llm.MODEL;
  const model = { used: llm.available() ? readModel : null, interpret: 'off', reasons: 'off' };
  let q = interpret(ask, party);
  if (llm.available()) {
    const t0 = Date.now();
    try { q = await llm.interpret(ask, party, readModel); model.interpret = 'ok'; }
    catch (e) { model.interpret = `fallback (${e.message})`; model.read_error = `${e.message}${e.detail ? `: ${e.detail}` : ''}`.slice(0, 260); }
    model.read_ms = Date.now() - t0;
  }
  const said = ask.toLowerCase();
  // A distance only counts if the request states one; the model must not invent a radius.
  if (!/\d\s*(mi|mile|miles|km|kilomet|block)/.test(said)) q.radiusKm = null;
  // Negation. Something the person said they do NOT want must never be treated as wanted.
  // Two checks: the model's own "avoid" list, and a plain reading of the sentence
  // ("no burgers", "not ice cream", "do not send us to a sports bar").
  q.avoid = (q.avoid || []).filter((a) => said.includes(a));
  const esc = (t) => t.replace(/[^a-z0-9 ]/gi, '').trim();
  const negated = (term) => Boolean(esc(term)) && (
    q.avoid.some((a) => a === term || a.split(' ').includes(term) || term.split(' ').includes(a))
    || new RegExp(`\\b(no|not|without|avoid|never|don'?t|do not|nothing|except|instead of|rather than)\\b[^.;,!?]{0,40}\\b${esc(term)}`, 'i').test(said));
  const termsOf = (c) => [c.toLowerCase(), ...(CUISINE_WORDS[c] || [])].filter((w) => said.includes(w));
  // A cuisine counts only if the request names it (or one of its dishes), and not only in the negative.
  q.cuisines = q.cuisines.filter((c) => { const t = termsOf(c); return t.length > 0 && !t.every(negated); });
  q.keywords = (q.keywords || []).filter((k) => !negated(k));
  // A kind of place counts only if the person's own words name it ("cocktail bar", "a cafe", "coffee shop").
  // The model's rewrite is not trusted for this: it turned "bagels and eggs" into a cafe search, and "before drinks" into a bar.
  const saysBar = /\b(bar|pub)s?\b/.test(said) && !negated('bar') && !negated('pub');
  const saysCafe = /\b(cafe|café|coffee shop)s?\b/.test(said) && !negated('cafe') && !negated('coffee shop');
  q.cuisines = q.cuisines.filter((c) => (c !== 'Bar or pub' || saysBar) && (c !== 'Cafe' || saysCafe));
  if (saysBar && !q.cuisines.includes('Bar or pub')) q.cuisines.push('Bar or pub');
  if (saysCafe && !q.cuisines.includes('Cafe')) q.cuisines.push('Cafe');
  // A food and a kind of place named together ("a steak dinner at a bar"): the food is the requirement
  // and the kind of place a preference. Before, a bar alone satisfied the request and the steak was lost.
  // If the model did not name the food, it is read from the person's own words.
  const KIND = ['Bar or pub', 'Cafe'];
  q.kindPreferred = [];
  if (saysBar || saysCafe) {
    let foods = q.cuisines.filter((c) => !KIND.includes(c));
    if (!foods.length) {
      const PLACE_WORDS = ['bistro', 'brasserie'];
      foods = Object.keys(CUISINE_WORDS).filter((c) => !KIND.includes(c)
        && [c.toLowerCase(), ...CUISINE_WORDS[c]].some((w) => !PLACE_WORDS.includes(w) && new RegExp(`\\b${w}s?\\b`).test(said) && !negated(w)));
    }
    if (foods.length) { q.kindPreferred = q.cuisines.filter((c) => KIND.includes(c)); q.cuisines = foods; }
  }
  // The search sent to Google carries only what Google can match: nothing unwanted, and none of the
  // things the app cannot check (parking, waits, step-free access).
  if (q.search) {
    let text = ` ${q.search.toLowerCase()} `;
    for (const a of q.avoid) text = text.replace(new RegExp(`\\b${esc(a)}\\b`, 'g'), ' ');
    text = text.replace(/\b(no|not|without|avoid|non)\b/g, ' ').replace(/\b(step[- ]free( access| entry)?|wheelchair|parking|wait(ing)?( times?)?|guaranteed|under \d+|\d+ (people|dollars))\b/g, ' ').replace(/\s+/g, ' ').trim();
    q.search = text.length >= 3 ? text : null;
  }
  // A stated budget per person ("under $30 each", "up to $40") is read by code, not guessed.
  const cap = said.match(/(?:under|below|less than|up to|at most|max(?:imum)?(?: of)?|no more than|budget(?: of)?)\s*\$?\s?(\d{1,3})\b|\$\s?(\d{1,3})\s*(?:each|per person|a head|pp|per head|or less|max)/);
  q.budgetCap = cap ? Number(cap[1] || cap[2]) : null;
  if (q.budgetCap && /\d\s*(mi|mile|miles|km|kilomet|block|min)/.test(said.slice(cap.index, cap.index + cap[0].length + 8))) q.budgetCap = null; // "up to 2 miles" is not a budget
  // A wish for quiet is checked against what a listing says about itself.
  // (set below) a wish for quiet is always listed as something the app cannot confirm
  q.wantsQuiet = /\b(quiet|not (too |so |very )?(loud|noisy)|hear each other|conversation|peaceful|calm)\b/.test(said);
  if (q.wantsQuiet && !(q.cannot || []).includes('noise level')) q.cannot = [...(q.cannot || []), 'noise level'];
  const visitor = String(b.visitor || '').slice(0, 64) || null;
  // Live data first. If Google fails or is over its daily limit, the backup list is used and the page says so.
  // If Google answers with no places, that is a real "nothing found" and the backup list is NOT used.
  // How far to look: a distance stated in the request wins; otherwise it follows walking or driving.
  q.reachKm = q.radiusKm || (travel === 'drive' ? DRIVE_KM : MAX_KM);
  let source = sample;
  const live = async () => {
    if (!google.available()) return null;
    try { const found = await google.getCandidates({ lat, lon, q, ask, mode: searchMode }); return found; }
    catch (e) { model.data = `fallback (${e.message})`; return null; }
  };
  const [remembered, fromGoogle] = await Promise.all([memory.picksForTags(q, visitor), live()]);
  let candidates = fromGoogle;
  let secondSearch = 'no';
  if (candidates) { source = google; model.data = 'ok'; }
  else candidates = await sample.getCandidates({ lat, lon });
  const picks = remembered.picks;
  model.memory = remembered.status;
  const rankAll = () => rank(candidates, { ...q, said, party, travel, day, minutes, origin: { lat, lon }, picks });
  let ranked = rankAll();
  // A cuisine was asked for and none of the open, in-range places has evidence of it: search once more
  // with the person's own words (unless they were already used) and rank the two lists together.
  if (source === google && !searchMode && q.cuisines.length && ranked.cuisineMatches === 0 && !/own words/.test(candidates.searchUsed || '')) {
    try {
      const more = await google.getCandidates({ lat, lon, q, ask, mode: 'own' });
      const seen = new Set(candidates.map((c) => c.id));
      const first = { used: candidates.searchUsed, text: candidates.searchText };
      candidates = candidates.concat(more.filter((c) => !seen.has(c.id)));
      candidates.searchUsed = `${first.used}, then own words`; candidates.searchText = first.text;
      secondSearch = 'ran: no match for the cuisine in the first search';
      ranked = rankAll();
    } catch (e) { secondSearch = `failed (${e.message})`; }
  }

  // The facts each reason may draw on. Reasons are written by a second, later
  // request (api/reasons.js) so the cards can be shown without waiting for them.
  // Where each one sits on price among the three is included only if cost matters to the request.
  const floor = (x) => (x.r.mains_from != null ? x.r.mains_from : x.r.set_from != null ? x.r.set_from : null);
  const known = ranked.top.map(floor).filter((v) => v != null);
  const costMatters = q.budget !== null || q.tags.includes('special');
  const level = (x) => {
    const v = floor(x);
    if (!costMatters || v == null || known.length < 2 || Math.max(...known) === Math.min(...known)) return null;
    if (v === Math.min(...known)) return 'Price among these three: lowest';
    if (v === Math.max(...known)) return 'Price among these three: highest';
    return 'Price among these three: middle';
  };
  ranked.top.forEach((x) => {
    const matched = x.why.filter((w) => !/[$\d]/.test(w));
    x.facts = [`Food: ${x.r.cuisine}`, x.r.has_summary === false ? null : `About: ${x.r.description}`, level(x), matched.length ? `Matches: ${matched.join('; ')}` : null].filter(Boolean).join('\n');
  });
  model.reasons = llm.available() ? 'pending' : 'off';

  const results = shuffle(ranked.top).map((x) => ({
    id: x.r.id,
    name: x.r.name,
    cuisine: x.r.cuisine,
    description: x.r.description,
    reason: null,
    facts: x.facts,
    why: x.why,
    walk_min: x.walk,
    distance_text: x.distanceText,
    rating_text: x.ratingText,
    price_text: x.priceText,
    open_text: x.openText,
    address: x.r.town ? `${x.r.address}, ${x.r.town}` : x.r.address,
    photo: x.r.photo,
    website: x.r.website,
    photo_credit: x.r.photo_credit || null,
    maps_url: x.r.maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${x.r.name} ${x.r.address} ${x.r.town}`)}`,
    picked_by: x.people,
  }));

  const notes = [];
  if (results.length === 0) notes.push(candidates.length === 0
    ? `We couldn't find ${q.cuisines.length ? `a verified ${q.cuisines.join(' or ')} match` : 'a match'} within your settings. Try a wider distance or a different ask.`
    : 'Nothing open and close enough for that time. Try another area, time or a wider distance.');
  else if (results.length < 3) notes.push(`Only ${results.length} fit. We would rather show fewer than pad the list.`);
  if (ranked.cuisineMissing && results.length) notes.push(travel === 'walk' && !q.radiusKm
    ? `We couldn't find a verified ${q.cuisines.join(' or ')} match within your settings. Changing Getting there to Driving or transit looks further. These are the nearest alternatives, not matches.`
    : `We couldn't find a verified ${q.cuisines.join(' or ')} match within your settings. These are the nearest alternatives, not matches.`);
  if (source.name === 'sample' && google.available()) notes.push('Live search is not answering right now, so these come from our small backup list of 35 restaurants. Try again in a moment for the full choice.');
  if (results.length && (q.budgetCap || /\$\s?\d|\d+\s?(dollars|bucks)/i.test(ask))) notes.push('Price ranges are Google\'s estimates per person, so we can\'t promise a meal fits an exact budget.');
  // Say so when the language model did not answer and the simpler keyword reading was used instead.
  if (llm.available() && model.interpret !== 'ok') notes.unshift('We used a simpler search this time, so some preferences may be missed.');
  if (results.length && party >= 6) notes.push(`We can't check that a place can seat ${party} together, so call ahead.`);
  if ((q.cannot || []).length && results.length) notes.push(`We can't check ${q.cannot.join(' or ')}, so call ahead.`);
  const message = notes.length ? notes.join(' ') : null;

  // What the page must send back, unchanged, to get the reasons.
  const reasonItems = results.map((r) => ({ id: r.id, facts: r.facts }));
  // A technical record of this search, saved without the request text or the browser code.
  const diag = JSON.stringify({
    label: String(b.visitor || '').startsWith('TEST-') ? 'test' : null,
    model: model.used, read_by: !llm.available() ? 'off' : model.interpret === 'ok' ? 'model' : 'fallback', read_error: model.read_error || null, read_ms: model.read_ms == null ? null : model.read_ms,
    data_source: source.name, data_status: model.data, total_ms: Date.now() - started, shown: results.length,
  });
  const reasonsFor = llm.available() && results.length ? { ask, items: reasonItems, signature: sign(JSON.stringify([ask, reasonItems])), diag, diag_signature: sign(diag) } : null;
  // With reasons to follow, the record is saved by that second request so it costs the person no time. Otherwise it is saved here.
  if (!reasonsFor) await memory.saveSearchLog(JSON.parse(diag));
  results.forEach((r) => { delete r.facts; });

  return res.status(200).json({
    request_id: crypto.randomUUID(),
    reasons_for: reasonsFor,
    source: source.name,
    source_note: source.note || null,
    place_name: placeName,
    interpreted: { cuisines: q.cuisines, tags: q.tags, budget: q.budget, budget_cap: q.budgetCap, avoid: q.avoid, wants_quiet: q.wantsQuiet, keywords: q.keywords, search: q.search || null, radius_km: q.radiusKm || null, reach_km: q.reachKm || null, cannot: q.cannot || [], method: q.method },
    model,
    results,
    travel,
    shown: results.map((r) => r.id),
    memory_on: remembered.status === 'ok',
    memory_changed: ranked.memoryChanged,
    memory_hits: ranked.memoryHits,
    counts: { considered: candidates.length, eligible: ranked.eligibleCount, dropped: ranked.dropped, labels: candidates.slice(0, 20).map((c) => c.cuisine), search_used: candidates.searchUsed || null, search_text: candidates.searchText || null, second_search: secondSearch, cuisine_matches: ranked.cuisineMatches, conflicts: ranked.conflicts },
    ms: Date.now() - started,
    message,
  });
};
