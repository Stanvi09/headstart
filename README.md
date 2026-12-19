# HeadStart

Student migraine support with AI-assessed, doctor-certified academic accommodations (React + Vite + Firebase + Ollama).

## Five portals

| Portal | What they do |
| --- | --- |
| **Student (patient)** | Logs daily habits, and when a migraine hits files an **episode report**: symptoms, affected schedule (deadlines, exams, labs) and pain points. |
| **Doctor** | Reviews each report with the AI's estimate, confirms or changes the severity, sets rest days, and issues (or declines) a **medical certificate**. |
| **Professor** | Receives the certificate for their own courses only, then **extends the deadline**, **grants a retest**, or declines. Never sees symptoms or logs. |
| **Parent** | Gets an **alert** the moment an episode is reported (severity + how to help), updated when the doctor confirms it, plus an optional weekly wellness digest. Can tap "I'm on it". |
| **Friend** | Same episode alerts and live status ("needs water", "resting") so they can help in person. No weekly digest. |

## The flow

1. Student files a report → the browser asks a local **Ollama** model for a severity estimate (mild / moderate / severe, score, concise summary, suggested rest days). Red-flag symptoms always force "severe" and an urgent-care warning.
2. Report goes to the doctor the student chose; parents and friends are alerted at the same time.
3. Doctor affirms or adjusts severity → certificate generated (PDF + 8-character verification code).
4. Each professor listed on the schedule decides per item: extend or retest (with a new date) or decline.

If Ollama isn't running, a transparent rule-based estimate is used and labelled as such, so the flow never blocks.

## Setup

```bash
npm install
cp .env.example .env   # fill in Firebase config
npm run dev            # http://localhost:3000
```

Firestore rules: paste `firestore.rules` into Firebase console → Firestore → Rules (or `scripts/publish-rules.sh`).

Demo data: open `/setup-demo` once (demo mode only). Creates 5 accounts, password `HeadStart@2026`:
`aarav@` (student), `doctor@`, `professor@`, `parent@`, `friend@` — all `@headstart.demo`.

### Ollama

```bash
ollama pull llama3.2
ollama serve
```

Locally that's all (Ollama allows `localhost` origins by default). For the deployed site, allow its origin, e.g.
`OLLAMA_ORIGINS=https://your-app.onrender.com ollama serve`. Change the model with `VITE_OLLAMA_MODEL`.

## Data & privacy

- `cases` — full report: student + chosen doctor only
- `caseAlerts` — severity/status for parents & friends who were allowed "Episode alerts"
- `certificates` — severity, rest days, deadlines for the listed professors; each professor can only write their own decisions
- `certCodes` — minimal lookup to verify a certificate code
