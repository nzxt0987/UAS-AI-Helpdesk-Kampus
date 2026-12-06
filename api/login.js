const {
  getAuthConfig,
  createToken,
  verifyToken,
  extractBearerToken,
} = require('./_auth');

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const auth = getAuthConfig();

  if (req.method === 'GET') {
    const token = extractBearerToken(req);
    const session = auth.configured ? verifyToken(token, auth.secret) : null;
    return res.status(200).json({
      configured: auth.configured,
      authenticated: Boolean(session),
      username: session?.sub || null,
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!auth.configured) {
    return res.status(500).json({
      error: 'AUTH_PASSWORD belum diatur pada file .env atau Vercel Environment Variables.',
    });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const username = String(body.username ?? '').trim();
  const password = String(body.password ?? '').trim();

  if (!username || !password) {
    return res.status(400).json({ error: 'Username dan password wajib diisi.' });
  }

  if (username !== auth.username || password !== auth.password) {
    return res.status(401).json({ error: 'Username atau password salah.' });
  }

  const token = createToken(username, auth.secret);
  return res.status(200).json({
    ok: true,
    token,
    username,
  });
};
