// Turns a plain-language request into a few tags the ranker understands.
// This is the simple keyword version. A language model will replace it once
// its key is connected; the output shape stays the same so nothing else changes.
const CUISINE_WORDS = {
  Japanese: ['japanese', 'sushi', 'ramen', 'omakase', 'sashimi'],
  Korean: ['korean', 'bibimbap', 'kbbq'],
  Thai: ['thai', 'pad thai', 'curry'],
  Chinese: ['chinese', 'dumpling', 'dim sum', 'noodles'],
  Italian: ['italian', 'pasta', 'pizza'],
  French: ['french', 'brasserie', 'bistro'],
  Greek: ['greek'],
  Mediterranean: ['mediterranean', 'middle eastern', 'mezze', 'meze', 'turkish'],
  Mexican: ['mexican', 'taco', 'tacos', 'burrito'],
  Peruvian: ['peruvian', 'ceviche'],
  Seafood: ['seafood', 'oyster', 'oysters', 'lobster', 'fish'],
  Steakhouse: ['steak', 'steakhouse'],
  Burgers: ['burger', 'burgers', 'hamburger'],
  Cafe: ['cafe', 'coffee', 'bakery', 'pastry', 'breakfast'],
  'Asian fusion': ['asian', 'fusion', 'bao'],
  'Bar or pub': ['bar', 'pub', 'beer', 'cocktail', 'cocktails'],
  American: ['american', 'comfort food'],
};

const TAG_WORDS = {
  sharing: ['share', 'sharing', 'tapas', 'small plates', 'family style', 'family-style'],
  date: ['date', 'romantic', 'anniversary'],
  group: ['group', 'friends', 'classmates', 'team', 'colleagues', 'coworkers'],
  quick: ['quick', 'fast', 'grab', 'in a hurry'],
  late: ['late night', 'late-night', 'after midnight'],
  special: ['special', 'celebrate', 'celebration', 'birthday', 'fancy', 'splurge', 'treat'],
  brunch: ['brunch'],
};

const LOW = ['cheap', 'budget', 'inexpensive', 'affordable', 'not too pricey', 'not too expensive', 'not expensive', 'not pricey'];
const HIGH = ['splurge', 'fancy', 'money no object', 'expensive is fine', 'high end', 'high-end', 'upscale'];

function has(text, phrase) {
  return new RegExp(`(^|[^a-z])${phrase.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}([^a-z]|$)`).test(text);
}

function interpret(ask, party) {
  const text = String(ask || '').toLowerCase();
  const cuisines = Object.keys(CUISINE_WORDS).filter((c) => CUISINE_WORDS[c].some((w) => has(text, w)));
  const tags = Object.keys(TAG_WORDS).filter((t) => TAG_WORDS[t].some((w) => has(text, w)));
  if (Number(party) >= 4 && !tags.includes('group')) tags.push('group');
  let budget = null;
  if (LOW.some((w) => has(text, w))) budget = 'low';
  else if (HIGH.some((w) => has(text, w))) budget = 'high';
  if (budget === 'low') tags.push('low-budget');
  if (budget === 'high') tags.push('high-budget');
  const far = text.match(/(\d+(?:\.\d+)?)\s*(miles?|mi|km|kilometers?|kilometres?)\b/);
  let radiusKm = null;
  if (far) radiusKm = Math.min(16, Math.max(0.5, Number(far[1]) * (far[2].startsWith('k') ? 1 : 1.609)));
  return { cuisines, tags: tags.sort(), budget, keywords: [], avoid: [], search: null, radiusKm, cannot: [], method: 'keywords' };
}

module.exports = { interpret, CUISINE_WORDS };
