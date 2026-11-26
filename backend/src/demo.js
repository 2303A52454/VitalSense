// Generates 31 days of realistic sample readings (with a few deliberate spikes) for demos.
const { K } = require('./ai');
const crypto = require('crypto');

const base = { hr: 72, sys: 118, dia: 76, glu: 95, spo2: 98, temp: 36.7, sleep: 7.2, steps: 7500 };
const sd = { hr: 5, sys: 6, dia: 4, glu: 9, spo2: 0.8, temp: 0.2, sleep: 0.8, steps: 2200 };

function demoReadings(now = Date.now()) {
  const rs = [];
  for (let d = 30; d >= 0; d--) {
    const r = { id: 'd' + crypto.randomBytes(5).toString('hex'), t: Math.round(now - d * 864e5 - Math.random() * 3e6) };
    K.forEach((m) => {
      const noise = (Math.random() + Math.random() + Math.random() - 1.5) * 1.6;
      let v = base[m] + noise * sd[m] + (m === 'sys' ? (30 - d) * 0.25 : 0);
      if (d === 4 && m === 'hr') v = 128;   // spike
      if (d === 2 && m === 'spo2') v = 92;  // dip
      if (d === 1 && m === 'glu') v = 172;  // high glucose
      if (m === 'spo2') v = Math.min(100, v);
      r[m] = m === 'temp' || m === 'sleep' ? +v.toFixed(1) : Math.round(v);
    });
    rs.push(r);
  }
  return rs;
}

module.exports = { demoReadings };
