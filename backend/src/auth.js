// Authentication: JWT creation and the middleware that protects private routes.
const jwt = require('jsonwebtoken');
const db = require('./db');

const SECRET = process.env.JWT_SECRET || 'vitalsense-dev-secret-change-me';

const sign = (user) => jwt.sign({ uid: user.id }, SECRET, { expiresIn: '7d' });

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please sign in.' });
  try {
    const { uid } = jwt.verify(token, SECRET);
    const user = db.users().find((u) => u.id === uid);
    if (!user) return res.status(401).json({ error: 'Account not found.' });
    req.user = user;
    next();
  } catch (e) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

module.exports = { sign, auth };
