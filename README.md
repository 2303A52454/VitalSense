# VitalSense – AI-Based Personal Health Monitoring System

Capstone project · Guide: M. Shilpa N · Team: Shifa Maheen,Saniya Begum,E Karthik, D Rithwik, Manali Reddy

Track heart rate, blood pressure, glucose, SpO₂, temperature, sleep and steps. The backend learns each
user's personal baseline, flags unusual readings, computes an explainable risk indicator and generates
wellness insights. **For awareness only. It does not diagnose and does not replace a doctor.**

## Folder structure

```
VitalSense/
├── backend/                  Node.js + Express REST API and AI layer
│   ├── server.js             App entry point (API + serves the frontend)
│   ├── package.json
│   ├── src/
│   │   ├── routes.js         All REST endpoints and input validation
│   │   ├── auth.js           JWT creation + route protection middleware
│   │   ├── ai.js             AI/analytics: anomaly detection, trends, risk score, insights
│   │   ├── db.js             JSON file database (swap for MongoDB/MySQL later)
│   │   └── demo.js           Sample-data generator for demos
│   ├── test/ai.test.js       Tests for the AI module
│   └── data/                 db.json is created here on first run
└── frontend/                 Browser UI (HTML, CSS, vanilla JavaScript)
    ├── index.html
    ├── css/style.css
    └── js/app.js             Dashboard, charts, forms, API client
```

## How to run (Windows / macOS / Linux)

1. Install **Node.js 18+** from https://nodejs.org
2. Open a terminal in the project and run:

```bash
cd VitalSense/backend
npm install
npm start
```

3. Open **http://localhost:5000** in your browser.

The backend serves the frontend, so one command starts everything.
In VS Code: **File → Open Folder → VitalSense**, then **Terminal → New Terminal**.

Optional: `npm test` runs the AI module tests. `npm run dev` restarts on file changes.
To use Live Server for the frontend instead, keep the backend running and open `frontend/index.html`
(the app automatically calls `http://localhost:5000/api`).

### Demo script
1. Create an account. 2. Click **Load sample data**. 3. Click vital cards to change the trend chart
(red dots = unusual for you). 4. **Insights** shows anomalies and suggestions. 5. **Alerts**: change a threshold.
6. **Add reading** with heart rate 150 to see a warning. 7. **Report** → print / save as PDF.

## REST API

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | No | Create account + profile, returns JWT |
| POST | `/api/auth/login` | No | Sign in, returns JWT |
| GET | `/api/me` | Yes | Profile, thresholds, readings |
| PUT | `/api/profile` | Yes | Update profile |
| PUT | `/api/thresholds` | Yes | Set alert thresholds (`{reset:true}` restores defaults) |
| POST | `/api/readings` | Yes | Add a reading (validated) |
| DELETE | `/api/readings/:id` | Yes | Delete a reading |
| GET | `/api/analysis` | Yes | AI results: anomalies, risk, alerts, insights, critical values |
| POST | `/api/demo` | Yes | Load 31 days of sample data |
| DELETE | `/api/account` | Yes | Delete account and data |
| GET | `/api/health` | No | Server status check |

Send the token as `Authorization: Bearer <token>`. You can test every endpoint in Postman.

## How it maps to the project slides

| Slide | Where it lives |
|---|---|
| Registration and profile | `routes.js` (`/auth/*`, `/profile`), frontend auth view |
| Data collection and preprocessing | `routes.js` validates ranges before saving |
| AI/ML analysis | `backend/src/ai.js` |
| Dashboard and alerts | `frontend/js/app.js` (charts, cards), `ai.js` (`alerts`, `critical`) |
| Personalised insights | `ai.js` (`insights`) |
| Security layer | bcrypt password hashing, JWT sessions, per-user data isolation |
| Explainable AI (future scope) | Risk score lists the factors that contributed |

## The AI explained (for your viva)
- **Anomaly detection:** each new reading is compared with that user's previous 30 readings using a robust z-score (median and MAD). |z| > 3.5 is flagged as "unusual for you". Median/MAD is used because averages are distorted by the very outliers we want to find.
- **Trend analysis:** least-squares slope over 14 days. A change above 5% is "rising" or "falling".
- **Risk indicator:** weighted evidence (out-of-range values, recent anomalies, BMI, age) converted to 0–100 with `1 − e^(−s)`, so risk rises smoothly and saturates. Every contributing factor is shown.
- **Honest limitation:** this is statistical and rule-based, not a trained Random Forest or SVM. With a labelled dataset, a Python scikit-learn service could replace `risk()`; the API would stay the same.

## Limitations and future work
- JSON file storage is for demos. For production use MongoDB or MySQL by replacing `db.js` and the queries in `routes.js`.
- Set a strong `JWT_SECRET` environment variable before deploying, and serve over HTTPS.
- No wearable integration yet. Planned: smartwatch APIs, real-time alerts, doctor/caregiver portal, scikit-learn models.
