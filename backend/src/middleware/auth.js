const jwt = require('jsonwebtoken');
const db = require('../db');
const isProd = process.env.NODE_ENV === 'production';

// Resolve the org IDs a user belongs to; cached briefly per-request lifecycle only (no global cache to avoid stale membership).
async function attachOrgs(req) {
  try {
    const { data } = await db.supabase.from('organization_members').select('org_id, role').eq('user_id', req.user.id);
    req.user.orgIds = (data || []).map(m => m.org_id);
    req.user.orgRoles = Object.fromEntries((data || []).map(m => [m.org_id, m.role]));
  } catch (e) {
    if (!isProd) console.log('[auth] org resolution failed:', e.message);
    req.user.orgIds = [];
    req.user.orgRoles = {};
  }
}

// Strict header-only auth — use on all normal REST routes.
async function auth(req, res, next) {
  const header = req.headers.authorization;
  const token = header && header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    if (!isProd) console.log(`[auth] ❌ No header token: ${req.method} ${req.originalUrl}`);
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    await attachOrgs(req);
    next();
  } catch (err) {
    if (!isProd) console.log(`[auth] ❌ Invalid token: ${err.name}`);
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// SSE-only auth — EventSource cannot set Authorization headers, so these
// routes (/nudge-stream, /realtime/stream) accept ?token= as a narrow, explicit exception.
async function sseAuth(req, res, next) {
  const header = req.headers.authorization;
  let token = header && header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token && req.query.token) token = req.query.token;

  if (!token) {
    if (!isProd) console.log(`[sseAuth] ❌ No token: ${req.method} ${req.originalUrl}`);
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    await attachOrgs(req);
    next();
  } catch (err) {
    if (!isProd) console.log(`[sseAuth] ❌ Invalid token: ${err.name}`);
    return res.status(401).json({ error: 'Invalid token' });
  }
}

module.exports = auth;
module.exports.auth = auth;
module.exports.sseAuth = sseAuth;