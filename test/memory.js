// Checks the choice memory against a stand-in database. Run with: node test/memory.js
process.env.SUPABASE_URL = 'https://example.supabase.co/rest/v1/';
process.env.SUPABASE_SECRET_KEY = 'test';
const assert = require('assert');
const mem = require('../lib/memory');

(async () => {
  let seen = null;
  const rows = [
    { choice: 'A', visitor: 'v1', tags: ['low-budget', 'sharing'], cuisines: [] },
    { choice: 'A', visitor: 'v1', tags: ['low-budget', 'sharing'], cuisines: [] },   // same person twice counts once
    { choice: 'A', visitor: 'v2', tags: ['group', 'low-budget', 'sharing'], cuisines: [] },
    { choice: 'B', visitor: 'v3', tags: ['sharing'], cuisines: ['Thai'] },           // shares only one item: not similar
    { choice: 'C', visitor: 'me', tags: ['low-budget', 'sharing'], cuisines: [] },   // the visitor's own pick is ignored
  ];
  global.fetch = async (url, opts) => { seen = { url, opts }; return { ok: true, status: 200, json: async () => rows }; };
  const out = await mem.picksForTags({ tags: ['low-budget', 'sharing'], cuisines: [] }, 'me');
  assert.deepEqual(out.picks, { A: 2 });
  assert.ok(seen.url.startsWith('https://example.supabase.co/rest/v1/picks?'), 'the address is tidied');
  assert.equal(seen.opts.headers.apikey, 'test');

  global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
  assert.deepEqual((await mem.picksForTags({ tags: ['date'], cuisines: [] }, 'me')).picks, {}, 'a database error means no boosts, not a failed search');

  global.fetch = async (url, opts) => { seen = { url, opts }; return { ok: true, status: 201 }; };
  assert.deepEqual(await mem.saveChoice({ request_id: 'x', choice: 'A' }), { saved: true });
  assert.equal(seen.opts.method, 'POST');
  global.fetch = async () => ({ ok: false, status: 409 });
  assert.equal((await mem.saveChoice({})).saved, false);
  const feedback = require('../api/feedback');
  const hit = (body) => new Promise((resolve) => { const res = { code: 200, status(c) { this.code = c; return this; }, json(o) { resolve({ code: this.code, body: o }); } }; feedback({ method: 'POST', body }, res); });
  global.fetch = async (url, opts) => { seen = { url, opts }; return { ok: true, status: 201 }; };
  assert.equal((await hit({ visitor: 'v1', answer: 'Maybe', comment: ' quicker ' })).body.saved, true);
  assert.ok(seen.url.endsWith('/rest/v1/feedback')); assert.deepEqual(JSON.parse(seen.opts.body), { visitor: 'v1', answer: 'maybe', comment: 'quicker' });
  assert.equal((await hit({ answer: 'definitely' })).code, 400);
  console.log('Memory checks passed.');
})().catch((e) => { console.error(e); process.exit(1); });
