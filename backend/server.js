// VitalSense backend entry point.
// Serves the REST API under /api and also serves the frontend folder,
// so `npm start` + http://localhost:5000 is all you need.
const path = require('path');
const express = require('express');
const cors = require('cors');
const routes = require('./src/routes');

const PORT = process.env.PORT || 5000;
const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
app.use('/api', routes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

app.use(express.static(path.join(__dirname, '..', 'frontend')));

// Last-resort error handler: never leak stack traces to the client.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong on the server.' });
});

app.listen(PORT, () => {
  console.log(`VitalSense running at http://localhost:${PORT}`);
  if (!process.env.JWT_SECRET) console.log('Tip: set JWT_SECRET in your environment for production use.');
});
