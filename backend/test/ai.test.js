// Run with: npm test   (no extra packages needed)
const assert = require('assert');
const { analyze, defaultTh } = require('../src/ai');
const { demoReadings } = require('../src/demo');

const user = { p: { name: 'Test', age: 30, g: 'Female', h: 165, w: 60 }, th: defaultTh(), readings: demoReadings() };
const a = analyze(user);

assert(a.risk.score >= 0 && a.risk.score <= 100, 'risk score is 0-100');
assert(a.anomalies.hr.some((x) => x.v === 128), 'detects the injected heart-rate spike');
assert(a.alerts.some((x) => x.m === 'spo2' && x.v === 92), 'raises an SpO2 alert');
assert(a.insights.length > 0, 'produces insights');

const empty = analyze({ ...user, readings: [] });
assert.strictEqual(empty.risk.score, 0, 'empty history has zero risk');

const crit = analyze({ ...user, readings: [{ id: 'x', t: Date.now(), spo2: 85 }] });
assert(crit.critical.length === 1, 'flags critical SpO2');
console.log('All AI module tests passed ✔');
