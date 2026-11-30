// Data source 2 of 2: live restaurant data from Google Places API (New).
// Returns the same shape as the sample source, so ranking, reasons and memory
// do not care where a restaurant came from. Google facts are used for the
// current answer only; nothing from Google is stored except the place ID of a pick.
const { CUISINE_WORDS } = require('../interpret');
const shortName = (n) => { const first = String(n || '').split('|')[0].trim(); return first.length >= 3 ? first : String(n || ''); };
const KEY = process.env.GOOGLE_MAPS_API_KEY || '';
const SEARCH = 'https://places.googleapis.com/v1/places:searchText';
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const FIELDS = [
  'places.id', 'places.displayName', 'places.shortFormattedAddress', 'places.location',
  'places.primaryTypeDisplayName', 'places.businessStatus', 'places.googleMapsUri',
  'places.editorialSummary', 'places.priceRange', 'places.priceLevel',
  'places.regularOpeningHours.periods', 'places.photos', 'places.types', 'places.rating', 'places.userRatingCount',
  // Yes/no attributes Google holds for a place (same price band as the description above).
  'places.liveMusic', 'places.goodForWatchingSports', 'places.goodForGroups', 'places.goodForChildren', 'places.outdoorSeating',
  'places.servesVegetarianFood', 'places.servesBrunch', 'places.servesWine', 'places.servesBeer', 'places.servesCocktails', 'places.reservable',
].join(',');

function available() {
  return Boolean(KEY) && process.env.DATA_SOURCE !== 'sample';
}

async function post(body, fieldMask, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const resp = await fetch(SEARCH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': fieldMask },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!resp.ok) { const e = new Error(`google_${resp.status}`); e.status = resp.status; throw e; }
    return await resp.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('google_timeout');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

const two = (n) => String(n).padStart(2, '0');

// Google lists opening periods with Sunday as day 0. The app uses Monday first
// and "HH:MM-HH:MM" strings, where an end at or before the start means "past midnight".
function toHours(regular) {
  if (!regular || !Array.isArray(regular.periods) || regular.periods.length === 0) {
    return Object.fromEntries(DAYS.map((d) => [d, null])); // not stated
  }
  const hours = Object.fromEntries(DAYS.map((d) => [d, []]));
  for (const p of regular.periods) {
    if (!p.open) continue;
    if (!p.close) return Object.fromEntries(DAYS.map((d) => [d, ['00:00-00:00']])); // open all day, every day
    const day = DAYS[(p.open.day + 6) % 7];
    hours[day].push(`${two(p.open.hour || 0)}:${two(p.open.minute || 0)}-${two(p.close.hour || 0)}:${two(p.close.minute || 0)}`);
  }
  return hours;
}

const LEVELS = { PRICE_LEVEL_INEXPENSIVE: '$', PRICE_LEVEL_MODERATE: '$$', PRICE_LEVEL_EXPENSIVE: '$$$', PRICE_LEVEL_VERY_EXPENSIVE: '$$$$' };

const ATTRS = ['liveMusic', 'goodForWatchingSports', 'goodForGroups', 'goodForChildren', 'outdoorSeating', 'servesVegetarianFood', 'servesBrunch', 'servesWine', 'servesBeer', 'servesCocktails', 'reservable'];

function toRestaurant(p) {
  let cuisine = ((p.primaryTypeDisplayName && p.primaryTypeDisplayName.text) || 'Restaurant').replace(/\s+restaurant$/i, '') || 'Restaurant';
  // When Google's label is just "Restaurant", look for a more specific type such as "seafood_restaurant".
  if (cuisine === 'Restaurant') {
    const specific = (p.types || []).find((t) => /_restaurant$/.test(t) && !/^(fast_food|fine_dining)_/.test(t));
    if (specific) cuisine = specific.replace(/_restaurant$/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  }
  const summary = (p.editorialSummary && p.editorialSummary.text) || null;
  const start = p.priceRange && p.priceRange.startPrice && Number(p.priceRange.startPrice.units);
  const end = p.priceRange && p.priceRange.endPrice && Number(p.priceRange.endPrice.units);
  const photo = Array.isArray(p.photos) && p.photos[0] ? p.photos[0] : null;
  const credit = photo && Array.isArray(photo.authorAttributions) && photo.authorAttributions[0] ? photo.authorAttributions[0].displayName : null;
  return {
    id: p.id,
    name: shortName(p.displayName && p.displayName.text) || 'Unnamed',
    cuisine,
    description: summary || (cuisine === 'Restaurant' ? 'A restaurant. Google Maps has no description for it.' : (/(bar|pub|cafe|shop|house|club|lounge|bakery|store|tavern|diner|bistro)$/i.test(cuisine) ? `${cuisine}.` : `${cuisine} restaurant.`)),
    has_summary: Boolean(summary),
    // true or false when Google states it; left out when Google does not say.
    attrs: Object.fromEntries(ATTRS.filter((k) => typeof p[k] === 'boolean').map((k) => [k, p[k]])),
    types: (p.types || []).join(' ').replace(/_/g, ' '),
    rating: Number.isFinite(p.rating) ? p.rating : null,
    rating_count: Number.isFinite(p.userRatingCount) ? p.userRatingCount : 0,
    address: p.shortFormattedAddress || '',
    town: '',
    lat: p.location && p.location.latitude,
    lon: p.location && p.location.longitude,
    hours: toHours(p.regularOpeningHours),
    hours_note: null,
    mains_from: Number.isFinite(start) && start > 0 ? start : null,
    mains_to: Number.isFinite(end) && end > 0 ? end : null,
    price_kind: 'person',
    price_level: LEVELS[p.priceLevel] || null,
    set_from: null,
    set_to: null,
    website: null,
    maps_url: p.googleMapsUri || null,
    photo: photo ? `/api/photo?name=${encodeURIComponent(photo.name)}` : null,
    photo_credit: credit,
    operational: !p.businessStatus || p.businessStatus === 'OPERATIONAL',
  };
}

// Builds the search text from what the request was read as, not from the raw request.
function queryText(q) {
  const named = (q.cuisines || []).filter((c) => c !== 'Cafe' && c !== 'Bar or pub');
  let search = q.search && !/^(restaurants?|food|somewhere to eat)$/i.test(q.search.trim()) ? q.search : null;
  // The model sometimes leaves the cuisine out of its phrase. A named cuisine must always reach the search.
  if (search && named.length) {
    const low = search.toLowerCase();
    const mentioned = named.some((c) => low.includes(c.toLowerCase()) || (CUISINE_WORDS[c] || []).some((w) => low.includes(w)));
    if (!mentioned) search = `${named.join(' ')} ${search}`;
  }
  if (!search && !named.length && !(q.keywords || []).length && q.budget === 'low') search = 'cheap eats';
  q = { ...q, search };
  if (q.search) return /(restaurant|cafe|coffee|shop|bar|pub|food|dining|eats|bakery|brunch|diner|bistro)/i.test(q.search) ? q.search : `${q.search} restaurant`;
  const words = [...(q.keywords || []), ...(q.cuisines || []).filter((c) => c !== 'Cafe' && c !== 'Bar or pub')];
  if ((q.cuisines || []).includes('Cafe')) return `${words.join(' ')} cafe`.trim();
  if ((q.cuisines || []).includes('Bar or pub')) return `${words.join(' ')} bar with food`.trim();
  if ((q.kindPreferred || []).includes('Bar or pub')) return `${words.join(' ')} bar`.trim();
  return `${words.join(' ')} restaurant`.trim();
}

// A second search is tried when the first finds fewer than MIN_FOUND places.
const MIN_FOUND = 5;
function ownWords(ask) {
  const text = String(ask || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!text || /^somewhere to eat$/i.test(text)) return null;
  return /(restaurant|cafe|bar|food|dining|eat|bakery|lunch|dinner|brunch|breakfast|bite)/i.test(text) ? text : `${text} restaurant`;
}

async function getCandidates({ lat, lon, q, ask, mode }) {
  // Only places inside the reach are asked for. (A "bias" alone let Google return its
  // best matches from all over the city, most of which were then too far to show.)
  const reach = (q && (q.reachKm || q.radiusKm)) || 2;
  const dLat = reach / 111;
  const dLon = reach / (111 * Math.cos((lat * Math.PI) / 180));
  const search = (textQuery) => post({
    textQuery,
    locationRestriction: { rectangle: { low: { latitude: lat - dLat, longitude: lon - dLon }, high: { latitude: lat + dLat, longitude: lon + dLon } } },
    maxResultCount: 20,
    languageCode: 'en',
  }, FIELDS, 6000).then((d) => d.places || []);
  // First choice: the language model's rewrite of the request, which keeps the food, the kind of
  // place, the mood and the price level and drops what Google cannot use. The person's own words
  // are the backup, used when there is no rewrite or the rewrite finds too few places.
  const own = ownWords(ask);
  const rewrite = q && q.method === 'model' && q.search ? queryText(q) : null;
  const order = mode === 'own' ? [own] : mode === 'rewrite' ? [rewrite] : [rewrite, own, queryText(q || {})];
  const tries = [...new Set(order.filter(Boolean))];
  if (!tries.length) tries.push(queryText(q || {}));
  let all = await search(tries[0]);
  let used = tries[0] === rewrite ? 'model rewrite' : tries[0] === own ? 'own words' : 'keywords';
  if (all.length < MIN_FOUND && tries[1]) {
    const seen = new Set(all.map((p) => p.id));
    const more = await search(tries[1]).catch(() => []);
    all = all.concat(more.filter((p) => !seen.has(p.id)));
    used += tries[1] === own ? ', then own words' : ', then keywords';
  }
  // Google returns its best matches first. Keep that order as a relevance score from 1 down towards 0.
  const out = all
    .map((p, i) => ({ ...toRestaurant(p), relevance: 1 - i / Math.max(all.length, 1) }))
    .filter((r) => r.operational && Number.isFinite(r.lat) && Number.isFinite(r.lon));
  out.searchUsed = used; out.searchText = tries[0];
  return out;
}

// Turns a typed place ("Harvard Square") into coordinates.
async function findPlace(text) {
  const data = await post({ textQuery: `${text}, Massachusetts`, maxResultCount: 1, languageCode: 'en' }, 'places.displayName,places.location', 3000);
  const p = (data.places || [])[0];
  if (!p || !p.location) return null;
  return { lat: p.location.latitude, lon: p.location.longitude, name: (p.displayName && p.displayName.text) || text };
}

// Returns a short-lived image address for a photo, without exposing the key.
async function photoUri(name, width) {
  if (!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(name)) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const resp = await fetch(`https://places.googleapis.com/v1/${name}/media?maxWidthPx=${width}&skipHttpRedirect=true`, { headers: { 'X-Goog-Api-Key': KEY }, signal: ctrl.signal });
    if (!resp.ok) return null;
    const data = await resp.json();
    return data.photoUri || null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { name: 'google', available, getCandidates, findPlace, photoUri, toHours, toRestaurant, queryText };
