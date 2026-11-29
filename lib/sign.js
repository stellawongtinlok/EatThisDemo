// Signs the facts the server hands to the browser, so that when the browser
// asks for reasons it can only send back exactly what the server gave it.
const crypto = require('crypto');

const SECRET = process.env.GROQ_API_KEY || process.env.SUPABASE_SECRET_KEY || 'local-development-only';

function sign(text) {
  return crypto.createHmac('sha256', SECRET).update(text).digest('hex').slice(0, 32);
}

function matches(text, signature) {
  const expected = sign(text);
  return typeof signature === 'string' && signature.length === expected.length
    && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

module.exports = { sign, matches };
