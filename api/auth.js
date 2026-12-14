// Registration, login and role checks. Passwords are bcrypt hashes; sessions are JWTs.
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { HttpError, oid } = require('./util');

const SECRET = process.env.JWT_SECRET || 'dev-only-secret';
const sign = (u) => jwt.sign({ sub: u._id.toString(), role: u.role, name: u.name }, SECRET, { expiresIn: '8h' });
const publicUser = (u) => ({ _id: u._id, name: u.name, email: u.email, role: u.role });

// Attaches req.user when a valid token is present; never rejects.
function authenticate(req, _res, next) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) {
    try {
      const p = jwt.verify(h.slice(7), SECRET);
      req.user = { _id: oid(p.sub), role: p.role, name: p.name };
    } catch { /* invalid token = anonymous */ }
  }
  next();
}

function requireAuth(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'log in first');
  next();
}

const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) throw new HttpError(401, 'log in first');
  if (!roles.includes(req.user.role)) throw new HttpError(403, `needs role: ${roles.join(' or ')}`);
  next();
};

const isStaff = (user) => user && ['staff', 'admin'].includes(user.role);

function router(db) {
  const r = express.Router();

  r.post('/register', async (req, res) => {
    const { name, email, password, phone } = req.body || {};
    if (!name || !email || !password) throw new HttpError(400, 'name, email and password are required');
    if (String(password).length < 8) throw new HttpError(400, 'password must be at least 8 characters');
    const user = {
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      passwordHash: await bcrypt.hash(String(password), 10),
      role: 'reporter',
      ...(phone ? { phone: String(phone) } : {}),
      createdAt: new Date()
    };
    const { insertedId } = await db.collection('users').insertOne(user);
    user._id = insertedId;
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  });

  r.post('/login', async (req, res) => {
    const { email, password } = req.body || {};
    const user = await db.collection('users').findOne({ email: String(email || '').trim().toLowerCase() });
    if (!user || !(await bcrypt.compare(String(password || ''), user.passwordHash))) throw new HttpError(401, 'wrong email or password');
    res.json({ token: sign(user), user: publicUser(user) });
  });

  r.get('/me', requireAuth, async (req, res) => {
    const user = await db.collection('users').findOne({ _id: req.user._id });
    if (!user) throw new HttpError(404, 'user not found');
    res.json(publicUser(user));
  });

  return r;
}

module.exports = { router, authenticate, requireAuth, requireRole, isStaff };
