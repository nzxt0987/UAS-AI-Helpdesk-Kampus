const crypto = require('crypto');

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const GUEST_MAX_REQUESTS = 5;
const GUEST_WINDOW_MS = 24 * 60 * 60 * 1000;
const GUEST_QUOTA_COOKIE = 'itb_yadika_guest_quota';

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

function parseCookies(req) {
  const raw = req.headers?.cookie || '';
  const map = {};
  for (const part of String(raw).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) map[key] = decodeURIComponent(val);
  }
  return map;
}

function readGuestQuotaCookie(req, secret) {
  const now = Date.now();
  const token = parseCookies(req)[GUEST_QUOTA_COOKIE];
  const data = verifyToken(token, secret);
  if (!data || data.sub !== 'guest-quota' || typeof data.used !== 'number' || typeof data.resetAt !== 'number' || data.resetAt <= now) {
    return { used: 0, resetAt: now + GUEST_WINDOW_MS };
  }
  return { used: Math.max(0, Math.floor(data.used)), resetAt: data.resetAt };
}

function buildGuestQuotaCookie(used, resetAt, secret) {
  const payload = { sub: 'guest-quota', used, resetAt, exp: resetAt };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded, secret);
  const maxAge = Math.max(1, Math.floor((resetAt - Date.now()) / 1000));
  return `${GUEST_QUOTA_COOKIE}=${encodeURIComponent(`${encoded}.${sig}`)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

module.exports = {
  GUEST_MAX_REQUESTS,
  GUEST_WINDOW_MS,
  getAuthConfig,
  createToken,
  verifyToken,
  extractBearerToken,
  readGuestQuotaCookie,
  buildGuestQuotaCookie,
};
