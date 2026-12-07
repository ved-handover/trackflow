const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const auth = require('../middleware/auth');

// List my orgs (with my role in each)
router.get('/', auth, async (req, res) => {
  const orgIds = req.user.orgIds || [];
  if (!orgIds.length) return res.json([]);
  const { data: orgs, error } = await db.supabase.from('organizations').select('*').in('id', orgIds);
  if (error) return res.status(500).json({ error: 'Database error' });
  res.json((orgs || []).map(o => ({ ...o, role: req.user.orgRoles[o.id] })));
});

// Create a new org (creator becomes owner)
router.post('/', auth, async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Name required' });
  const id = uuidv4();
  const { error: orgErr } = await db.supabase.from('organizations').insert({ id, name, created_by: req.user.id });
  if (orgErr) return res.status(500).json({ error: 'Failed to create org' });
  const { error: memErr } = await db.supabase.from('organization_members').insert({ org_id: id, user_id: req.user.id, role: 'owner' });
  if (memErr) return res.status(500).json({ error: 'Failed to add owner membership' });
  res.json({ id, name, role: 'owner' });
});

// List members of an org (must be a member)
router.get('/:orgId/members', auth, async (req, res) => {
  if (!(req.user.orgIds || []).includes(req.params.orgId)) return res.status(404).json({ error: 'Not found' });
  const { data, error } = await db.supabase
    .from('organization_members').select('user_id, role, users(name, email)').eq('org_id', req.params.orgId);
  if (error) return res.status(500).json({ error: 'Database error' });
  res.json((data || []).map(m => ({ user_id: m.user_id, role: m.role, name: m.users?.name, email: m.users?.email })));
});

// Add a member by email (owner only)
router.post('/:orgId/members', auth, async (req, res) => {
  const orgId = req.params.orgId;
  if (req.user.orgRoles[orgId] !== 'owner') return res.status(403).json({ error: 'Only owners can add members' });
  const { email, role = 'member' } = req.body;
  if (!email) return res.status(400).json({ error: 'Email required' });

  const { data: user, error: findErr } = await db.supabase.from('users').select('id').eq('email', email.toLowerCase()).maybeSingle();
  if (findErr || !user) return res.status(404).json({ error: 'User not found — they must register first' });

  const { error: insErr } = await db.supabase
    .from('organization_members').upsert({ org_id: orgId, user_id: user.id, role }, { onConflict: 'org_id,user_id' });
  if (insErr) return res.status(500).json({ error: 'Failed to add member' });
  res.json({ ok: true });
});

// Remove a member (owner only, cannot remove self if last owner)
router.delete('/:orgId/members/:userId', auth, async (req, res) => {
  const orgId = req.params.orgId;
  if (req.user.orgRoles[orgId] !== 'owner') return res.status(403).json({ error: 'Only owners can remove members' });
  const { error } = await db.supabase.from('organization_members').delete().eq('org_id', orgId).eq('user_id', req.params.userId);
  if (error) return res.status(500).json({ error: 'Failed to remove member' });
  res.json({ ok: true });
});

module.exports = router;
