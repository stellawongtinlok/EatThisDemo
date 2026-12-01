// The language model does two jobs and only these two:
//   1. read the request into tags (interpret)
//   2. write one short reason per restaurant that code has already chosen (reasons)
// It never picks restaurants and is never the source of a fact. If the model is
// slow, missing or returns something unusable, the app falls back to keyword
// matching and to code-written reasons, so a search never fails because of it.
const URL = 'https://api.groq.com/openai/v1/chat/completions';
// The smaller model reads requests and the larger one writes the reasons. Each has its own per-minute
// allowance on the provider's free plan, so the two steps do not compete (see evaluation/2026-11-30-reliability.md).
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
// Writing in a set voice is harder than tagging, so the reasons use the larger model.
const WRITER = process.env.GROQ_WRITER_MODEL || 'openai/gpt-oss-120b';

const CUISINES = ['American', 'Asian fusion', 'Bar or pub', 'Burgers', 'Cafe', 'Chinese', 'French', 'Greek', 'Italian', 'Japanese', 'Korean', 'Mediterranean', 'Mexican', 'Peruvian', 'Seafood', 'Steakhouse', 'Thai'];
const TAGS = ['sharing', 'date', 'group', 'quick', 'late', 'special', 'brunch'];
// Things people ask for that the app has no data on. It says so once, plainly, instead of guessing.
const CANNOT = ['table availability', 'wait times', 'parking', 'noise level', 'dietary needs', 'step-free access', 'whether it is a chain'];

function available() {
  return Boolean(process.env.GROQ_API_KEY);
}

async function post(body, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const resp = await fetch(URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!resp.ok) {
      const e = new Error(`http_${resp.status}`); e.status = resp.status;
      // The provider says why (for example which per-minute limit was reached). Keep a short copy for the log.
      try { const body = await resp.json(); e.detail = String((body.error && (body.error.message || body.error.code)) || '').replace(/ in organization `[^`]*`/, '').slice(0, 220); } catch (x) { e.detail = ''; }
      const wait = resp.headers && resp.headers.get && resp.headers.get('retry-after');
      if (wait) e.detail = `${e.detail} [retry-after ${wait}s]`.trim();
      throw e;
    }
    const data = await resp.json();
    return JSON.parse(data.choices[0].message.content);
  } catch (e) {
    if (e.name === 'AbortError') { const t = new Error('timeout'); t.detail = `no answer within ${ms} ms`; throw t; }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function ask(system, user, name, schema, ms, model = MODEL) {
  const body = {
    model,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    // Reading a request should give the same answer every time; writing a reason may vary a little.
    temperature: name === 'request_tags' ? 0 : 0.4,
    max_completion_tokens: 900,
    response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
    reasoning_effort: 'low',
  };
  try {
    return await post(body, ms);
  } catch (e) {
    // Some models reject the reasoning setting; try once without it.
    if (e.status === 400) { delete body.reasoning_effort; return post(body, ms); }
    throw e;
  }
}

const INTERPRET_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['cuisines', 'tags', 'budget', 'keywords', 'avoid', 'search', 'radius_miles', 'cannot_check'],
  properties: {
    cuisines: { type: 'array', items: { type: 'string' } },
    tags: { type: 'array', items: { type: 'string', enum: TAGS } },
    budget: { type: 'string', enum: ['low', 'mid', 'high', 'unstated'] },
    keywords: { type: 'array', items: { type: 'string' } },
    avoid: { type: 'array', items: { type: 'string' } },
    search: { type: 'string' },
    radius_miles: { type: 'number' },
    cannot_check: { type: 'array', items: { type: 'string', enum: CANNOT } },
  },
};

async function interpret(request, party, model = MODEL) {
  const system = [
    'You turn a restaurant request into search tags. Reply with JSON only.',
    'cuisines: only cuisines the person asked for or clearly implied (for example "sushi" implies Japanese). Any cuisine is allowed, as one word where possible (Lebanese, Turkish, Indian, Ethiopian). Use "Bar or pub" only if they want to go to a bar or pub, and "Cafe" only if they want a cafe or coffee shop. Never include a cuisine or kind of place they said they do not want. Leave empty if none.',
    'tags: sharing (wants food to share), date, group (three or more people), quick (short on time), late (late at night), special (a celebration or treat), brunch.',
    'budget: low if they want it cheap or not pricey, high if they are happy to spend, mid if they say moderate, otherwise unstated. Never invent an amount.',
    'keywords: up to four specific dishes or foods they named and want, lower case. Never include something they said they do not want. Leave empty if none.',
    'avoid: up to four things they said they do NOT want, each one or two plain words, lower case (for example "sports bar", "chain", "ice cream", "burgers", "tasting menu", "takeaway"). Leave empty if none.',
    'search: rewrite the request as a Google Maps search, at most fourteen words. Keep every detail Google can match: the food or dishes, the kind of place, the mood or setting, the price level and the standard (for example "cosy quiet casual wine bar with small plates to share", "cheap pad thai", "Michelin star fine dining"). Drop what Google cannot use: who is coming, the day, the time, the number of people, and anything about parking, waiting, access or exact prices. Google matches words, so never write "not" or "no". Turn each thing they do not want into its opposite ("not loud" becomes "quiet", "not tacky" becomes "classy" or "elegant", "nothing fancy" becomes "casual"); if there is no clear opposite, leave it out. Always include any cuisine or food they named. Only if they named no food and no kind of place at all, write "restaurants".',
    'radius_miles: how far they said they are willing to go, in miles (convert kilometres). Use 0 if they did not say.',
    'cannot_check: any of these they asked about: table availability (space, walk-ins, getting a table), wait times, parking, noise level (quiet, not loud, able to hear each other), dietary needs (allergies, gluten-free, halal and so on), step-free access (stairs, wheelchair, mobility), whether it is a chain (no chains, independent). Leave empty if none.',
    'Use only what the request says. Do not guess.',
  ].join('\n');
  const out = await ask(system, `Request: ${request}\nPeople: ${party}`, 'request_tags', INTERPRET_SCHEMA, 3500, model);
  const cuisines = (out.cuisines || []).map((c) => String(c).trim()).filter((c) => /^[A-Za-z][A-Za-z -]{2,24}$/.test(c))
    .map((c) => CUISINES.find((k) => k.toLowerCase() === c.toLowerCase()) || c.charAt(0).toUpperCase() + c.slice(1).toLowerCase()).slice(0, 4);
  const tags = (out.tags || []).filter((t) => TAGS.includes(t));
  if (Number(party) >= 4 && !tags.includes('group')) tags.push('group');
  const budget = out.budget === 'low' || out.budget === 'high' ? out.budget : null;
  if (budget === 'low') tags.push('low-budget');
  if (budget === 'high') tags.push('high-budget');
  const keywords = (out.keywords || []).map((k) => String(k).toLowerCase().trim()).filter((k) => k.length > 2 && k.length < 30).slice(0, 4);
  const avoid = (out.avoid || []).map((k) => String(k).toLowerCase().replace(/[^a-z ]/g, '').trim()).filter((k) => k.length > 2 && k.length < 25).slice(0, 4);
  const search = String(out.search || '').replace(/[^\w\s'&-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || null;
  const miles = Number(out.radius_miles);
  const radiusKm = Number.isFinite(miles) && miles > 0 ? Math.min(16, Math.max(0.5, miles * 1.609)) : null;
  const cannot = (out.cannot_check || []).filter((c) => CANNOT.includes(c));
  return { cuisines, tags: [...new Set(tags)].sort(), budget, keywords, avoid, search, radiusKm, cannot, method: 'model' };
}

const REASONS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reasons'],
  properties: {
    reasons: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['n', 'reason'],
        properties: { n: { type: 'integer' }, reason: { type: 'string' } },
      },
    },
  },
};

// A reason that talks about missing information is thrown away.
const MISSING = /\b(no|not|isn't|aren't|without)\b[^.]*\b(info|information|details?|listed|provided|stated|mentioned|specified|known)\b/i;

// A reason must not claim a place lacks something: the app only knows what a listing mentions,
// not what a kitchen serves. Such a reason is dropped and the card shows Google's description.
const LACKS = /^(no|not)\b|\b(doesn't|does not|don't|do not|won't|isn't|aren't) (serve|have|offer|do|make|sell)\b|\bno [a-z' -]{2,30}\b(here|on the menu|, but)|\bwithout (a|an|any) /i;

// Checks that every number in a text also appears in the given facts.
// Reasons are now refused if they contain any digit at all (prices, times and
// distances are shown on the card by code), so this is kept as a helper.
function numbersOk(reason, facts) {
  const pattern = /\d+(?:[.:]\d+)?/g;
  const known = new Set(facts.match(pattern) || []);
  return (reason.match(pattern) || []).every((n) => known.has(n));
}

// items: [{ facts: string }]. Returns an array of reason strings or nulls, same order.
async function reasons(request, items) {
  const system = [
    'You are the voice of Eat This: a warm friend who just knows where to eat. You write one line per restaurant saying why it fits what the person asked for.',
    '',
    'Tone: warm, relaxed and certain, like texting a friend. Facts: plain and checkable, never an opinion.',
    'Shape: usually two short sentences. The first places it for them ("This is the sharing one.", "The budget pick.", "Easy one."). The second gives the fact behind it.',
    'Length: 6 to 16 words in total.',
    '',
    'Rules:',
    '- Speak to what they asked for. Name what matches: the food, the sharing, the occasion, the budget.',
    '- Use only the facts given for that restaurant. No opinions or judgements: nothing about how good, nice, cosy, lively, popular or authentic it is, and nothing about service, noise, reviews, allergies or diets.',
    '- No digits at all, and no amounts written as words either ("around ten"): no prices, times or distances. The card already shows them.',
    '- Mention sharing, groups, dates or occasions only if the person asked about them.',
    '- Price: mention it only if the request talks about cost, budget or a treat, and only if a "Price among these three" fact is given. Work it into the sentence the way a friend would: "easiest on the wallet", "kind to the budget", "costs a bit more than the other two", "sits between the other two on price", "the one to save up for". Never end a line with a bare label such as "lowest priced", "middle priced" or "highest priced".',
    '- Claim a match only when the facts show it. It suits sharing only if the facts mention sharing, tapas, small plates or family-style. It is the budget pick only if it is the lowest priced of the three.',
    '- Never comment on what you do not know. No "no info", "not listed", "details not provided" or similar. If you know little about a place, just say what kind of food it is.',
    '- You only know what the facts say. If the facts do not mention a dish, a drink or a feature the person asked for, you do not know whether the place has it. Never say or imply that a place lacks it: no "No pasta here", "no chicken sandwich", "does not serve". Just say what the facts do show.',
    '- If the kind of food is different from what was asked, you may say what it is instead ("French Mediterranean, if you fancy a change"). Never write "missing", "not mentioned" or "not stated".',
    '- No hedging ("might", "could", "perhaps"), no hype ("amazing", "perfect", "best"), no exclamation marks, emoji or questions.',
    '- Plain words. Not "vibe", "spot", "gem", "elevated", "curated" or "experience". Do not repeat the restaurant name.',
    '- Give each of the three a different opening.',
    '',
    'Examples of the voice (facts differ each time, so do not copy them):',
    'Asked for food to share on a budget; facts: tapas-style sharing plates -> "This is the sharing one. Tapas, made for passing plates around."',
    'Asked for food to share on a budget; facts: rice bowls and noodle soups, lowest priced of the three -> "The budget pick. More a bowl each than a shared table."',
    'Asked for food to share on a budget; facts: oysters and lobster rolls, highest priced of the three -> "Oysters and lobster rolls. It costs more than the other two."',
    'Asked for Italian, a bit special but not too expensive; facts: handmade pasta, wine bar, lowest priced of the three -> "Handmade pasta and a wine bar. Easiest on the wallet of the three."',
    'Asked for Italian, a bit special but not too expensive; facts: regional Italian, private dining, highest priced of the three -> "The step-up one. Regional Italian, and it costs a bit more than the others."',
    'Asked for Italian for a date; facts: French Mediterranean, seasonal menu -> "French Mediterranean, if you fancy a change. Seasonal menu."',
    'Asked for a fried chicken sandwich; facts: casual eatery, comfort food classics -> "Casual place for comfort food classics. Close by, too."',
    'Asked for Thai tonight (no mention of cost); facts: noodles, curries, lowest priced of the three -> "Noodles and curries, cooked to order. Thai, as asked."',
    'Asked for raw fish, happy to spend; facts: omakase set menu -> "The one for an occasion. Sushi, course by course."',
    'Asked for raw fish, happy to spend; facts: sushi and sashimi with mains priced individually -> "Sushi and sashimi off the menu, so you spend what you like."',
    'Asked for a quick lunch; facts: cafe and bakery -> "Easy one. Cafe and bakery, in and out."',
    '',
    'Reply with JSON only: one entry per restaurant, using its number n.',
  ].join('\n');
  const user = `Request: ${request}\n\n${items.map((it, i) => `Restaurant ${i + 1}\n${it.facts}`).join('\n\n')}`;
  const out = await ask(system, user, 'reasons', REASONS_SCHEMA, 5000, WRITER);
  const result = items.map(() => null);
  for (const r of out.reasons || []) {
    const i = Number(r.n) - 1;
    const text = String(r.reason || '').trim();
    if (i >= 0 && i < items.length && text.length >= 8 && text.length <= 140 && !/[!?\d]/.test(text) && !MISSING.test(text) && !LACKS.test(text)) {
      result[i] = text;
    }
  }
  return result;
}

module.exports = { available, interpret, reasons, MODEL, numbersOk };
