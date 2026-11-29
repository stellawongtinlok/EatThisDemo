// GET /api/photo?name=places/.../photos/...&w=400
// Redirects to a Google-hosted image. Keeps the API key on the server.
const google = require('../lib/sources/google');

module.exports = async (req, res) => {
  const name = String((req.query && req.query.name) || '');
  const width = Math.min(800, Math.max(100, Number(req.query && req.query.w) || 400));
  if (!google.available()) { res.statusCode = 404; return res.end('No photo source.'); }
  const uri = await google.photoUri(name, width);
  if (!uri) { res.statusCode = 404; return res.end('No photo.'); }
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.statusCode = 302;
  res.setHeader('Location', uri);
  return res.end();
};
