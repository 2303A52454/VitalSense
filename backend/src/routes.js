// REST API. All routes except /auth/* require a valid JWT (Authorization: Bearer <token>).
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('./db');
const { sign, auth } = require('./auth');
const { analyze, M, K, defaultTh } = require('./ai');
const { demoReadings } = require('./demo');

const router = express.Router();
const inRange = (v, lo, hi) => v !== '' && v != null && !isNaN(+v) && +v >= lo && +v <= hi;
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

// Returns a clean profile object, or a string describing the validation error.
function cleanProfile(b) {
  const p = { name: String(b.name || '').trim().slice(0, 80), age: +b.age, g: b.g, h: +b.h, w: +b.w };
  if (!p.name) return 'Name is required.';
  if (!inRange(p.age, 1, 120)) return 'Age must be between 1 and 120.';
  if (!['Female', 'Male', 'Other'].includes(p.g)) return 'Please choose a gender.';
  if (!inRange(p.h, 50, 250)) return 'Height must be between 50 and 250 cm.';
  if (!inRange(p.w, 10, 400)) return 'Weight must be between 10 and 400 kg.';
  return p;
}

/* ---------- Auth ---------- */
router.post('/auth/register', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const pw = String(req.body.pw || '');
  if (!/^\S+@\S+\.\S+$/.test(email)) return bad(res, 'Enter a valid email address.');
  if (pw.length < 6) return bad(res, 'Password must be at least 6 characters.');
  const p = cleanProfile(req.body);
  if (typeof p === 'string') return bad(res, p);
  if (db.users().some((u) => u.email === email)) return bad(res, 'An account with this email already exists. Sign in instead.', 409);
  const user = { id: crypto.randomUUID(), email, hash: bcrypt.hashSync(pw, 10), p, th: defaultTh(), readings: [] };
  db.users().push(user);
  db.persist();
  res.status(201).json({ token: sign(user) });
});

router.post('/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = db.users().find((u) => u.email === email);
  if (!user || !bcrypt.compareSync(String(req.body.pw || ''), user.hash)) return bad(res, 'Email or password is incorrect.', 401);
  res.json({ token: sign(user) });
});

/* ---------- Profile & data ---------- */
router.get('/me', auth, (req, res) => {
  const { p, th, readings } = req.user;
  res.json({ p, th, readings });
});

router.put('/profile', auth, (req, res) => {
  const p = cleanProfile(req.body);
  if (typeof p === 'string') return bad(res, p);
  req.user.p = p;
  db.persist();
  res.json({ p });
});

router.put('/thresholds', auth, (req, res) => {
  if (req.body.reset) req.user.th = defaultTh();
  else {
    const th = {};
    for (const m of K) {
      const t = req.body[m];
      if (!t || isNaN(+t.lo) || isNaN(+t.hi) || !(+t.lo < +t.hi)) return bad(res, `${M[m].n}: minimum must be below maximum.`);
      th[m] = { lo: +t.lo, hi: +t.hi };
    }
    req.user.th = th;
  }
  db.persist();
  res.json({ th: req.user.th });
});

router.post('/readings', auth, (req, res) => {
  const t = +req.body.t;
  if (!t || isNaN(t)) return bad(res, 'A valid date and time is required.');
  const r = { id: 'r' + crypto.randomBytes(6).toString('hex'), t };
  let n = 0;
  for (const m of K) {
    const v = req.body[m];
    if (v === undefined || v === null || v === '') continue;
    if (!inRange(v, M[m].a[0], M[m].a[1])) return bad(res, `${M[m].n} should be between ${M[m].a[0]} and ${M[m].a[1]} ${M[m].u}.`);
    r[m] = +v;
    n++;
  }
  if (!n) return bad(res, 'Enter at least one value.');
  req.user.readings.push(r);
  db.persist();
  res.status(201).json(r);
});

router.delete('/readings/:id', auth, (req, res) => {
  const before = req.user.readings.length;
  req.user.readings = req.user.readings.filter((r) => r.id !== req.params.id);
  if (req.user.readings.length === before) return bad(res, 'Reading not found.', 404);
  db.persist();
  res.json({ ok: true });
});

/* ---------- AI analysis ---------- */
router.get('/analysis', auth, (req, res) => res.json(analyze(req.user)));

/* ---------- Demo data & account removal ---------- */
router.post('/demo', auth, (req, res) => {
  req.user.readings.push(...demoReadings());
  db.persist();
  res.json({ added: 31 });
});

router.delete('/account', auth, (req, res) => {
  const i = db.users().findIndex((u) => u.id === req.user.id);
  db.users().splice(i, 1);
  db.persist();
  res.json({ ok: true });
});

module.exports = router;
