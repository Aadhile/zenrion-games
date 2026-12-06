const crypto = require('crypto');
const { verifyPassword } = require('./password');
const { games } = require('../data/games');

const TOKEN_LIFETIME_SECONDS = 60 * 60;
const TWO_FACTOR_LIFETIME_SECONDS = 5 * 60;
const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;
const PASSWORD_HASH_PATTERN = /^[a-f0-9]{32}:[a-f0-9]{128}$/i;
const BASE32_PATTERN = /^[A-Z2-7]+=*$/i;

class ConfigurationError extends Error {}

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body !== undefined) {
    let value;
    if (typeof req.body === 'string') {
      try {
        value = JSON.parse(req.body);
      } catch {
        throw new Error('Invalid JSON');
      }
    } else {
      value = req.body;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Invalid JSON');
    }
    return value;
  }

  let raw = '';
  for await (const chunk of req) {
    raw += chunk.toString();
    if (Buffer.byteLength(raw, 'utf8') > 1024 * 1024) {
      throw new Error('Request body too large');
    }
  }
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Invalid JSON');
    }
    return value;
  } catch {
    throw new Error('Invalid JSON');
  }
}

function getConfiguration() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new ConfigurationError('JWT_SECRET must contain at least 32 bytes.');
  }

  let users;
  try {
    users = JSON.parse(process.env.ZENRION_USERS || '');
  } catch {
    throw new ConfigurationError('ZENRION_USERS must be valid JSON.');
  }
  if (!Array.isArray(users) || users.length === 0) {
    throw new ConfigurationError('ZENRION_USERS must be a non-empty JSON array.');
  }

  const ids = new Set();
  const usernames = new Set();
  for (const user of users) {
    if (
      !user ||
      !['string', 'number'].includes(typeof user.id) ||
      typeof user.username !== 'string' ||
      !USER_ID_PATTERN.test(String(user.id)) ||
      !USERNAME_PATTERN.test(user.username || '') ||
      typeof user.displayName !== 'string' ||
      typeof user.email !== 'string' ||
      typeof user.joined !== 'string' ||
      !PASSWORD_HASH_PATTERN.test(user.passwordHash || '') ||
      typeof user.totpSecret !== 'string' ||
      !BASE32_PATTERN.test(user.totpSecret || '') ||
      decodeBase32(user.totpSecret).length < 16 ||
      !['user', 'admin'].includes(user.role)
    ) {
      throw new ConfigurationError('A ZENRION_USERS record is missing valid required fields.');
    }
    const id = String(user.id);
    const username = user.username.toLowerCase();
    if (ids.has(id) || usernames.has(username)) {
      throw new ConfigurationError('ZENRION_USERS IDs and usernames must be unique.');
    }
    ids.add(id);
    usernames.add(username);
    if (!Array.isArray(user.library || [])) {
      throw new ConfigurationError('Each user library must be a JSON array.');
    }
  }

  return { secret, users };
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function sign(payload, secret) {
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const body = encode(payload);
  const content = `${header}.${body}`;
  const signature = crypto.createHmac('sha256', secret).update(content).digest('base64url');
  return `${content}.${signature}`;
}

function verify(token, secret, expectedType) {
  if (typeof token !== 'string') throw new Error('Invalid token');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid token');

  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid token');
  }
  if (header.alg !== 'HS256' || header.typ !== 'JWT' || payload.type !== expectedType) {
    throw new Error('Invalid token');
  }

  const expected = crypto.createHmac('sha256', secret).update(`${parts[0]}.${parts[1]}`).digest();
  let actual;
  try {
    actual = Buffer.from(parts[2], 'base64url');
  } catch {
    throw new Error('Invalid token');
  }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
    throw new Error('Invalid token');
  }
  if (!Number.isInteger(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error('Expired token');
  }
  return payload;
}

function decodeBase32(value) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = value.toUpperCase().replace(/=+$/, '');
  let bits = '';
  for (const char of clean) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error('Invalid TOTP secret');
    bits += index.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
    bytes.push(parseInt(bits.slice(offset, offset + 8), 2));
  }
  return Buffer.from(bytes);
}

function totp(secret, counter) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1000000).padStart(6, '0');
}

function verifyTotp(secret, value) {
  if (typeof value !== 'string' || !/^\d{6}$/.test(value)) return false;
  const counter = Math.floor(Date.now() / 1000 / 30);
  const candidate = Buffer.from(value);
  for (let offset = -1; offset <= 1; offset += 1) {
    const expected = Buffer.from(totp(secret, counter + offset));
    if (crypto.timingSafeEqual(candidate, expected)) return true;
  }
  return false;
}

function publicUser(user) {
  const libraryIds = new Set(
    (user.library || []).map((item) => (typeof item === 'string' ? item : item && item.id))
  );
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    joined: user.joined,
    role: user.role,
    library: games.catalog.filter((game) => libraryIds.has(game.id)),
  };
}

function issueToken(user, secret, type, lifetime) {
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub: String(user.id), type, iat: now, exp: now + lifetime }, secret);
}

function authenticatedUser(req, configuration) {
  const header = req.headers.authorization || '';
  const match = /^Bearer ([^\s]+)$/.exec(header);
  if (!match) return null;
  try {
    const payload = verify(match[1], configuration.secret, 'session');
    return configuration.users.find((user) => String(user.id) === payload.sub) || null;
  } catch {
    return null;
  }
}

function withHandler(handler) {
  return async (req, res) => {
    try {
      const { secret, users } = getConfiguration();
      await handler(req, res, { secret, users });
    } catch (error) {
      if (error instanceof ConfigurationError) {
        return send(res, 503, { error: 'API configuration is incomplete. Check the deployment environment variables.' });
      }
      if (error.message === 'Invalid JSON' || error.message === 'Request body too large') {
        return send(res, 400, { error: 'Invalid request body' });
      }
      console.error('Zenrion API request failed:', error);
      return send(res, 500, { error: 'Internal server error' });
    }
  };
}

const handlers = {
  login: withHandler(async (req, res, { secret, users }) => {
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    const body = await readBody(req);
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (username.length > 64 || password.length > 1024) {
      return send(res, 400, { error: 'Invalid request body' });
    }

    const user = users.find((item) => item.username.toLowerCase() === username);
    let passwordMatches = false;
    if (user) {
      try {
        passwordMatches = verifyPassword(password, user.passwordHash);
      } catch {
        passwordMatches = false;
      }
    }
    if (!user || !passwordMatches) {
      return send(res, 401, { error: 'Invalid username or password' });
    }

    return send(res, 200, {
      requiresTwoFactor: true,
      tempToken: issueToken(user, secret, '2fa-pending', TWO_FACTOR_LIFETIME_SECONDS),
      displayName: user.displayName,
    });
  }),

  verifyTwoFactor: withHandler(async (req, res, { secret, users }) => {
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    const body = await readBody(req);
    let payload;
    try {
      payload = verify(body.tempToken, secret, '2fa-pending');
    } catch {
      return send(res, 401, { error: 'Invalid or expired session' });
    }

    const user = users.find((item) => String(item.id) === payload.sub);
    if (!user || !verifyTotp(user.totpSecret, body.code)) {
      return send(res, 401, { error: 'Invalid verification code' });
    }
    return send(res, 200, {
      success: true,
      token: issueToken(user, secret, 'session', TOKEN_LIFETIME_SECONDS),
    });
  }),

  me: withHandler(async (req, res, configuration) => {
    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
    const user = authenticatedUser(req, configuration);
    if (!user) return send(res, 401, { error: 'Missing or invalid authorization token' });
    return send(res, 200, publicUser(user));
  }),

  profile: withHandler(async (req, res, configuration) => {
    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
    const requester = authenticatedUser(req, configuration);
    if (!requester) return send(res, 401, { error: 'Missing or invalid authorization token' });
    const id = String((req.query && req.query.id) || '');
    if (String(requester.id) !== id && requester.role !== 'admin') {
      return send(res, 403, { error: 'You may only view your own profile.' });
    }
    const target = configuration.users.find((user) => String(user.id) === id);
    if (!target) return send(res, 404, { error: 'User not found' });
    return send(res, 200, publicUser(target));
  }),

  adminUsers: withHandler(async (req, res, configuration) => {
    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
    const requester = authenticatedUser(req, configuration);
    if (!requester) return send(res, 401, { error: 'Missing or invalid authorization token' });
    if (requester.role !== 'admin') return send(res, 403, { error: 'Admin access required' });
    return send(
      res,
      200,
      configuration.users.map((user) => ({
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        role: user.role,
      }))
    );
  }),

  dashboard: async (req, res) => {
    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
    let user = null;
    const authHeader = req.headers && req.headers.authorization;
    if (authHeader) {
      try {
        const configuration = getConfiguration();
        user = authenticatedUser(req, configuration);
      } catch {
        user = null;
      }
    }
    return send(res, 200, {
      authenticated: Boolean(user),
      displayName: user ? user.displayName : null,
      role: user ? user.role : null,
      hero: games.crimsonVanguard,
      library: user ? publicUser(user).library : [],
      recommended: games.recommended,
      catalog: games.catalog,
    });
  },
};

module.exports = handlers;
