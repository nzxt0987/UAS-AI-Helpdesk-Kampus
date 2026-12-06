const crypto = require('crypto');

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function getAuthConfig() {
  const username = (process.env.AUTH_USERNAME || 'admin').trim();
  const password = (process.env.AUTH_PASSWORD || '').trim();
  const secret = (
    process.env.AUTH_SECRET ||
    `${username}:${password}:${process.env.OPENROUTER_API_KEY || 'itb-yadika-helpdesk'}`
  ).trim();

  return { username, password, secret, configured: Boolean(password) };
}

function signPayload(encodedPayload, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
}

function createToken(username, secret, role = 'admin') {
  const payload = {
    sub: username,
    role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return null;
  }

  const [encodedPayload, providedSig] = token.split('.');
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = signPayload(encodedPayload, secret);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (!payload?.sub || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function extractBearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return '';
  }
  return header.slice(7).trim();
}

module.exports = {
  getAuthConfig,
  createToken,
  verifyToken,
  extractBearerToken,
};
