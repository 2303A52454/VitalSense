// AI / analytics layer.
//  1. Anomaly detection: robust z-score (median + MAD) against the user's OWN rolling baseline.
//  2. Time-series trend: least-squares slope over the last 14 days.
//  3. Risk indicator: explainable weighted score -> 0-100 via 1 - exp(-s).
//  4. Rule-based critical-value checks and personalised wellness insights.
// Everything here is awareness-only, never a diagnosis.

// Metric definitions: default normal range (lo/hi) and plausible input limits (a).
const M = {
  hr:    { n: 'Heart rate',    u: 'bpm',   lo: 50,   hi: 110,   a: [20, 250] },
  sys:   { n: 'Systolic BP',   u: 'mmHg',  lo: 90,   hi: 140,   a: [60, 250] },
  dia:   { n: 'Diastolic BP',  u: 'mmHg',  lo: 60,   hi: 90,    a: [30, 150] },
  glu:   { n: 'Blood glucose', u: 'mg/dL', lo: 70,   hi: 140,   a: [30, 600] },
  spo2:  { n: 'SpO₂',          u: '%',     lo: 94,   hi: 100,   a: [50, 100] },
  temp:  { n: 'Temperature',   u: '°C',    lo: 35.5, hi: 38,    a: [30, 43] },
  sleep: { n: 'Sleep',         u: 'h',     lo: 6,    hi: 10,    a: [0, 24] },
  steps: { n: 'Steps',         u: 'steps', lo: 3000, hi: 40000, a: [0, 100000] },
};
const K = Object.keys(M);
const DAY = 864e5;

const defaultTh = () => Object.fromEntries(K.map((m) => [m, { lo: M[m].lo, hi: M[m].hi }]));
const median = (a) => {
  const s = [...a].sort((x, y) => x - y), h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};

function analyze(u, now = Date.now()) {
  const series = (m, days) => {
    const from = days ? now - days * DAY : 0;
    return u.readings.filter((r) => r[m] != null && r.t >= from).sort((a, b) => a.t - b.t).map((r) => ({ t: r.t, v: r[m] }));
  };
  const latest = (m) => { const s = series(m); return s[s.length - 1]; };
  const bmi = () => (u.p.w && u.p.h ? u.p.w / (u.p.h / 100) ** 2 : null);

  // 'ok' | 'warn' | 'bad' relative to the user's own thresholds.
  const status = (m, v) => {
    const t = u.th[m], span = t.hi - t.lo;
    if (v < t.lo) return v < t.lo - span * 0.15 ? 'bad' : 'warn';
    if (v > t.hi) return v > t.hi + span * 0.15 ? 'bad' : 'warn';
    return 'ok';
  };

  // 1. Anomaly detection: a reading is unusual if its robust z-score vs. the previous 30 readings exceeds 3.5.
  function anomalies(m) {
    const s = series(m), out = [];
    for (let i = 5; i < s.length; i++) {
      const w = s.slice(Math.max(0, i - 30), i).map((p) => p.v);
      const md = median(w);
      const mad = Math.max(median(w.map((x) => Math.abs(x - md))), Math.abs(md) * 0.02, 0.1);
      const z = (0.6745 * (s[i].v - md)) / mad;
      if (Math.abs(z) > 3.5) out.push({ t: s[i].t, v: s[i].v, z, base: md });
    }
    return out;
  }

  // 2. Trend: direction of change over the last 14 days (>5% = rising/falling).
  function trend(m) {
    const s = series(m, 14);
    if (s.length < 4) return null;
    const n = s.length, x = s.map((p) => (p.t - s[0].t) / DAY), y = s.map((p) => p.v);
    const mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
    const den = x.reduce((a, b) => a + (b - mx) ** 2, 0) || 1;
    const slope = x.reduce((a, b, i) => a + (b - mx) * (y[i] - my), 0) / den;
    const change = (slope * (x[n - 1] || 1)) / (Math.abs(my) || 1);
    return { slope, pct: change * 100, dir: Math.abs(change) < 0.05 ? 'stable' : change > 0 ? 'rising' : 'falling' };
  }

  // 3. Explainable risk score.
  function risk() {
    const factors = [];
    let s = 0;
    K.forEach((m) => {
      const l = latest(m);
      if (!l) return;
      const t = u.th[m], w = t.hi - t.lo;
      const dev = l.v < t.lo ? (t.lo - l.v) / w : l.v > t.hi ? (l.v - t.hi) / w : 0;
      if (dev > 0) {
        const c = Math.min(1.2, 0.4 + dev * 2);
        s += c;
        factors.push([`${M[m].n} is ${l.v < t.lo ? 'below' : 'above'} your range (${l.v} ${M[m].u})`, c]);
      }
      const recent = anomalies(m).filter((a) => a.t > now - 7 * DAY);
      if (recent.length) {
        const c = 0.35 * Math.min(3, recent.length);
        s += c;
        factors.push([`${recent.length} unusual ${M[m].n.toLowerCase()} reading(s) this week`, c]);
      }
    });
    const b = bmi();
    if (b && (b < 18.5 || b >= 30)) { s += 0.4; factors.push([`BMI ${b.toFixed(1)} is outside the typical range`, 0.4]); }
    else if (b && b >= 25) { s += 0.2; factors.push([`BMI ${b.toFixed(1)} is slightly high`, 0.2]); }
    if (u.p.age >= 60) { s += 0.2; factors.push(['Age adds a small baseline risk', 0.2]); }
    const score = Math.round(100 * (1 - Math.exp(-s)));
    return {
      score,
      cat: score < 25 ? 'Low' : score < 55 ? 'Moderate' : 'Elevated',
      cls: score < 25 ? 'ok' : score < 55 ? 'warn' : 'bad',
      f: factors.sort((a, b) => b[1] - a[1]),
    };
  }

  // Alerts for the last 14 days: any reading outside the user's thresholds.
  function alerts() {
    const out = [];
    K.forEach((m) => series(m, 14).forEach((p) => {
      const st = status(m, p.v);
      if (st !== 'ok') out.push({ t: p.t, m, v: p.v, st, txt: `${M[m].n} ${p.v} ${M[m].u} is ${p.v < u.th[m].lo ? 'below' : 'above'} the ${u.th[m].lo}–${u.th[m].hi} range` });
    }));
    return out.sort((a, b) => b.t - a.t);
  }

  // Rule-based emergency check on readings from the last 24 hours.
  function critical() {
    const g = (m) => { const l = latest(m); return l && l.t > now - DAY ? l.v : null; };
    const c = [], sp = g('spo2'), sy = g('sys'), gl = g('glu'), hr = g('hr'), tp = g('temp');
    if (sp != null && sp < 90) c.push(`SpO₂ of ${sp}% is very low`);
    if (sy != null && sy >= 180) c.push(`Systolic pressure of ${sy} is very high`);
    if (gl != null && (gl < 54 || gl > 350)) c.push(`Glucose of ${gl} mg/dL is dangerous`);
    if (hr != null && (hr < 40 || hr > 150)) c.push(`Heart rate of ${hr} bpm is extreme`);
    if (tp != null && tp >= 39.5) c.push(`Temperature of ${tp} °C is very high`);
    return c;
  }

  // Personalised wellness suggestions.
  function insights() {
    const o = [];
    K.forEach((m) => {
      const t = trend(m);
      if (t && latest(m) && t.dir !== 'stable') o.push(`${M[m].n} has been ${t.dir} over the last 2 weeks (${t.pct > 0 ? '+' : ''}${t.pct.toFixed(1)}%).`);
    });
    const avg = (s) => s.reduce((x, p) => x + p.v, 0) / s.length;
    const sl = series('sleep', 7), st = series('steps', 7);
    if (sl.length >= 3) { const a = avg(sl); o.push(a < 7 ? `You average ${a.toFixed(1)} h of sleep. Aim for 7–9 h with a regular bedtime.` : `Your ${a.toFixed(1)} h sleep average looks healthy. Keep your schedule steady.`); }
    if (st.length >= 3) { const a = avg(st); o.push(a < 6000 ? `You average about ${Math.round(a)} steps a day. Adding a 15-minute walk can lift this toward 7,000–10,000.` : `Great activity: about ${Math.round(a)} steps a day.`); }
    const sys = latest('sys'); if (sys && sys.v > 130) o.push('Blood pressure is on the high side. Reduce salt, stay active and limit caffeine; recheck at rest.');
    const glu = latest('glu'); if (glu && glu.v > 140) o.push('Glucose is above range. Favour whole grains and fibre, limit sugary drinks and discuss with your clinician.');
    const b = bmi(); if (b && b >= 25) o.push('A balanced diet and regular activity can help bring BMI toward the 18.5–24.9 range.');
    o.push('Drink water through the day and take short movement breaks if you sit for long periods.');
    return o;
  }

  return {
    anomalies: Object.fromEntries(K.map((m) => [m, anomalies(m)])),
    risk: risk(),
    critical: critical(),
    insights: insights(),
    alerts: alerts(),
  };
}

module.exports = { analyze, M, K, defaultTh };
