// The language model does two jobs and only these two:
//   1. read the request into tags (interpret)
//   2. write one short reason per restaurant that code has already chosen (reasons)
// It never picks restaurants and is never the source of a fact. If the model is
// slow, missing or returns something unusable, the app falls back to keyword
// matching and to code-written reasons, so a search never fails because of it.
const URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
// Writing in a set voice is harder than tagging, so the reasons use the larger model.
const WRITER = process.env.GROQ_WRITER_MODEL || 'openai/gpt-oss-120b';

const CUISINES = ['American', 'Asian fusion', 'Bar or pub', 'Burgers', 'Cafe', 'Chinese', 'French', 'Greek', 'Italian', 'Japanese', 'Korean', 'Mediterranean', 'Mexican', 'Peruvian', 'Seafood', 'Steakhouse', 'Thai'];
const TAGS = ['sharing', 'date', 'group', 'quick', 'late', 'special', 'brunch'];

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
    if (!resp.ok) { const e = new Error(`http_${resp.status}`); e.status = resp.status; throw e; }
    const data = await resp.json();
    return JSON.parse(data.choices[0].message.content);
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('timeout');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function ask(system, user, name, schema, ms, model = MODEL) {
  const body = {
    model,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    temperature: 0.4,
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
  required: ['cuisines', 'tags', 'budget', 'keywords'],
  properties: {
    cuisines: { type: 'array', items: { type: 'string', enum: CUISINES } },
    tags: { type: 'array', items: { type: 'string', enum: TAGS } },
    budget: { type: 'string', enum: ['low', 'mid', 'high', 'unstated'] },
    keywords: { type: 'array', items: { type: 'string' } },
  },
};

async function interpret(request, party) {
  const system = [
    'You turn a restaurant request into search tags. Reply with JSON only.',
    'cuisines: only cuisines the person asked for or clearly implied (for example "sushi" implies Japanese). Leave empty if none.',
    'tags: sharing (wants food to share), date, group (three or more people), quick (short on time), late (late at night), special (a celebration or treat), brunch.',
    'budget: low if they want it cheap or not pricey, high if they are happy to spend, mid if they say moderate, otherwise unstated. Never invent an amount.',
    'keywords: up to four specific dishes or foods they named, lower case. Leave empty if none.',
    'Use only what the request says. Do not guess.',
  ].join('\n');
  const out = await ask(system, `Request: ${request}\nPeople: ${party}`, 'request_tags', INTERPRET_SCHEMA, 3500);
  const cuisines = (out.cuisines || []).filter((c) => CUISINES.includes(c)).slice(0, 4);
  const tags = (out.tags || []).filter((t) => TAGS.includes(t));
  if (Number(party) >= 4 && !tags.includes('group')) tags.push('group');
  const budget = out.budget === 'low' || out.budget === 'high' ? out.budget : null;
  if (budget === 'low') tags.push('low-budget');
  if (budget === 'high') tags.push('high-budget');
  const keywords = (out.keywords || []).map((k) => String(k).toLowerCase().trim()).filter((k) => k.length > 2 && k.length < 30).slice(0, 4);
  return { cuisines, tags: [...new Set(tags)].sort(), budget, keywords, method: 'model' };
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

// A reason is kept only if every number in it also appears in that
// restaurant's own facts. This stops invented prices, times and distances.
function numbersOk(reason, facts) {
  const pattern = /\d+(?:[.:]\d+)?/g;
  const known = new Set(facts.match(pattern) || []);
  return (reason.match(pattern) || []).every((n) => known.has(n));
}

// items: [{ facts: string }]. Returns an array of reason strings or nulls, same order.
async function reasons(request, items) {
  const system = [
    'You are the voice of Eat This: the friend who just knows where to eat. You write one line per restaurant saying why it fits what the person asked for.',
    '',
    'Voice: nonchalant confidence. Short sentences. Decisions are stated, not offered. No hedging ("might", "could", "perhaps", "if you like"), no hype ("amazing", "perfect", "best", "must-try"), no sales talk.',
    'Length: 5 to 14 words. One or two short sentences.',
    '',
    'Rules:',
    '- Speak to what they asked for. Name the thing that matches: the food, the sharing, the occasion, the budget.',
    '- Use only the facts given for that restaurant. Nothing about atmosphere, noise, service, quality, popularity, reviews, allergies or diets.',
    '- No numbers, prices, walking times or opening hours. The card already shows them.',
    '- Do not repeat the restaurant name. No exclamation marks, emoji or questions.',
    '- If it misses part of the request, say so plainly and say what it does offer. Honesty is part of the voice.',
    '- Claim a match only when the facts show it. Say it suits sharing only if the facts mention sharing, tapas, small plates or family-style. Say it is cheap only if it is the lowest priced of the three; "lowest of the three" is all you know about cost.',
    '- Plain words. Not "vibe", "spot", "gem", "elevated", "curated" or "experience".',
    '- Give each of the three a different angle. Do not start two lines the same way.',
    '',
    'Examples of the voice (facts differ each time, do not copy them):',
    'Request "something to share, not too pricey" + tapas, lowest prices of the three -> "Small plates to pass around. Easiest on the wallet too."',
    'Request "something to share, not too pricey" + seafood, highest prices -> "Oysters and lobster rolls. Not the cheap one."',
    'Request "raw fish, happy to spend" + omakase set menu -> "Sushi, course by course. This is the splurge."',
    'Request "quick lunch" + cafe with sandwiches -> "Sandwiches and pastries. In and out."',
    '',
    'Reply with JSON only: one entry per restaurant, using its number n.',
  ].join('\n');
  const user = `Request: ${request}\n\n${items.map((it, i) => `Restaurant ${i + 1}\n${it.facts}`).join('\n\n')}`;
  const out = await ask(system, user, 'reasons', REASONS_SCHEMA, 5000, WRITER);
  const result = items.map(() => null);
  for (const r of out.reasons || []) {
    const i = Number(r.n) - 1;
    const text = String(r.reason || '').trim();
    if (i >= 0 && i < items.length && text.length >= 8 && text.length <= 140 && !/[!]/.test(text) && numbersOk(text, items[i].facts)) {
      result[i] = text;
    }
  }
  return result;
}

module.exports = { available, interpret, reasons, MODEL, numbersOk };
