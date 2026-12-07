const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');

// ── Per-email login throttle (in-memory) ────────────────────────────────────
const loginAttempts = new Map(); // email -> { count, firstAttemptAt }
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 min

function checkThrottle(email) {
  const now = Date.now();
  const rec = loginAttempts.get(email);
  if (!rec || now - rec.firstAttemptAt > WINDOW_MS) return null;
  if (rec.count >= MAX_ATTEMPTS) return Math.ceil((rec.firstAttemptAt + WINDOW_MS - now) / 1000);
  return null;
}
function recordFailure(email) {
  const now = Date.now();
  const rec = loginAttempts.get(email);
  if (!rec || now - rec.firstAttemptAt > WINDOW_MS) loginAttempts.set(email, { count: 1, firstAttemptAt: now });
  else rec.count++;
}
function clearThrottle(email) { loginAttempts.delete(email); }
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of loginAttempts) if (now - v.firstAttemptAt > WINDOW_MS) loginAttempts.delete(k);
}, 5 * 60 * 1000);

router.post('/register', async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password || !name) return res.status(400).json({ error: 'Missing fields' });
  if (password.length < 6) return res.status(400).json({ error: 'Password too short' });

  const { data: existing, error: findError } = await db.supabase
    .from('users').select('id').eq('email', email.toLowerCase()).maybeSingle();
  if (findError) { console.error('Register find error:', findError); return res.status(500).json({ error: 'Database error' }); }
  if (existing) return res.status(409).json({ error: 'Email already registered' });

  const hash = bcrypt.hashSync(password, 10);
  const id = uuidv4();

  const { error: insertError } = await db.supabase
    .from('users').insert({ id, email: email.toLowerCase(), password_hash: hash, name });
  if (insertError) { console.error('Register insert error:', insertError); return res.status(500).json({ error: 'Failed to create user' }); }

  // Day 13: auto-create personal org + owner membership
  const orgId = uuidv4();
  const { error: orgError } = await db.supabase.from('organizations').insert({ id: orgId, name: `${name}'s workspace`, created_by: id });
  if (orgError) console.error('Org create error:', orgError);
  else {
    const { error: memberError } = await db.supabase.from('organization_members').insert({ org_id: orgId, user_id: id, role: 'owner' });
    if (memberError) console.error('Org member insert error:', memberError);
  }

  const token = jwt.sign({ id, email, name }, process.env.JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id, email, name } });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Missing fields' });
  const emailLc = email.toLowerCase();

  const retryAfter = checkThrottle(emailLc);
  if (retryAfter) return res.status(429).json({ error: `Too many attempts. Try again in ${retryAfter}s` });

  const { data: user, error: findError } = await db.supabase
    .from('users').select('*').eq('email', emailLc).maybeSingle();
  if (findError) { console.error('Login error:', findError); return res.status(500).json({ error: 'Database error' }); }

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    recordFailure(emailLc);
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  clearThrottle(emailLc);

  const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, process.env.JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
});

module.exports = router;