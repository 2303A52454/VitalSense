// Tiny file-based database (JSON). Zero setup, perfect for a capstone demo.
// To move to MongoDB/MySQL later, only this file and routes.js need to change.
const fs = require('fs');
const path = require('path');

const FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json');
let data = { users: [] };

try {
  data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch (e) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
}

// Write to a temp file first, then rename, so a crash can never corrupt the database.
function persist() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, FILE);
}

module.exports = { users: () => data.users, persist };
