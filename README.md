# Fathom Works

Fathom Works is a Next.js application that contains four working venture MVPs for the hard part of AI: stateful agent environments, audit-ready evaluation evidence, calibrated expert benches, and broker-reviewed customs refund triage.

The four products are:

| Product | Category | Score | Verdict |
| --- | --- | ---: | --- |
| StateProof | Vertical RL environments | 15/25 | Lead bet — fund only on a paid pilot |
| Attest | Enterprise evaluation and evidence | 13/25 | Watch — 2027 business, or pivot to vendor evidence |
| BenchLedger | Niche expert network | 14/25 | Watch — RTL first, exclusive executable gold set |
| DutyDesk | Service-as-a-software / AI-native BPO | 12/25 | Pass as a product — broker service only, if counsel approves |

Scores come from an independent six-agent red-team panel. They are judgment, not market proof.

The application is honest about its limits: it claims no customers, no revenue, no letters of intent, and no benchmark results. All people and clients in seed data are sample records.

## Repository layout

```text
app/
  (app)/          Authenticated product consoles and decision memo
  api/            Server-side API routes
  login/          Login page
  page.tsx        Public overview
components/       React consoles and shared UI
lib/              Engines, validation, auth, database, tests
docs/             Architecture and production notes
```

## Tech stack

- Next.js 16 (App Router)
- React 19
- TypeScript (strict mode)
- SQLite through `better-sqlite3`
- Zod for request validation
- Vitest for engine tests
- No external service is required to run the MVP

## Quick start

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```bash
DEMO_MODE=1
AUTH_SECRET=replace-with-at-least-32-random-bytes
DEMO_EMAIL=founder@fathomworks.local
DEMO_PASSWORD=replace-with-a-strong-password
DATABASE_PATH=./data/app.db
```

Then install and run:

```bash
npm ci
npm run dev
```

Open `http://localhost:3012`. In demo mode the login page shows the demo credentials.

For a non-demo local run, set `DEMO_MODE=0` and use `BOOTSTRAP_EMAIL` and `BOOTSTRAP_PASSWORD` instead.

## Production configuration

Set these environment variables in production:

| Variable | Required | Purpose |
| --- | --- | --- |
| `AUTH_SECRET` | Yes | Session and evidence signing secret. At least 32 random characters. |
| `DATABASE_PATH` | Yes | Absolute path to the SQLite file on a persistent volume. |
| `DEMO_MODE` | Yes | Must be `0` in production. |
| `BOOTSTRAP_EMAIL` | Yes when demo mode is off | First owner account email. |
| `BOOTSTRAP_PASSWORD` | Yes when demo mode is off | First owner account password. At least 10 characters. |
| `ALLOW_INSECURE_COOKIES` | No | Set to `1` only behind a trusted proxy that terminates TLS incorrectly. |

Generate a secret with:

```bash
openssl rand -hex 32
```

The first production start creates one workspace and one owner account from the bootstrap variables. Passwords are stored as `scrypt` hashes.

## Database

SQLite is used for simplicity and local durability. In production:

- Put `DATABASE_PATH` on a persistent volume.
- Back up the database file and its WAL files together.
- Run one application instance per database file. SQLite is not a shared multi-writer database.
- Do not deploy this to a serverless platform that cannot keep a writable local file.

## Security controls

- Passwords use `scrypt` with a random salt and constant-time comparison.
- Sessions are random tokens stored only as SHA-256 hashes.
- Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production unless explicitly disabled.
- Login attempts are rate-limited and locked after repeated failures.
- API routes require authentication and validate JSON with Zod.
- Request bodies are limited to 1 MB.
- Cross-site requests are blocked with origin and `Sec-Fetch-Site` checks.
- Security headers are set in `next.config.ts`.
- All product writes are validated on the server.

## Tests and checks

```bash
npm test        # 34 engine tests
npm run typecheck
npm run build
```

The tests cover StateProof scoring and state transitions, Attest validators and digests, BenchLedger calibration and margins, and DutyDesk triage and review gates.

## API overview

Authentication:

- `POST /api/auth/login`
- `POST /api/auth/logout`

StateProof:

- `POST /api/stateproof/episodes`
- `POST /api/stateproof/episodes/:id/actions`
- `POST /api/stateproof/episodes/:id/submit`

Attest:

- `GET /api/evidence/cases`
- `POST /api/evidence/runs`
- `GET /api/evidence/runs/:id/manifest`
- `GET /api/evidence/manifests/:id/download`

BenchLedger:

- `GET /api/bench/specialists`
- `POST /api/bench/specialists`
- `GET /api/bench/assessments`
- `POST /api/bench/assessments`
- `GET /api/bench/work-orders`
- `POST /api/bench/work-orders`

DutyDesk:

- `POST /api/duty/entries/:id/triage`
- `POST /api/duty/lines/:id/review`
- `GET /api/duty/entries/:id/packet`

## Architecture

Each product has a deterministic engine in `lib/`:

- `lib/stateproof.ts`: resettable AP scenario state, tool actions, weighted rubric, critical-failure caps, episode export.
- `lib/evidence.ts`: control-mapped cases, deterministic validators, JSON and JSONL ingestion, run summaries, SHA-256 digests, HMAC signatures, tamper verification.
- `lib/bench.ts`: specialist register, calibration scoring, rolling averages, tier and status rules, work-order margin ledger in integer cents, audit events.
- `lib/duty.ts`: seeded entry import, deterministic triage, confidence scoring, four-eyes reviewer gate, reject and escalation paths, broker packet export.

The database schema in `lib/db.ts` creates all tables and seeds sample data on first run. Writes are transactional where a multi-step update needs atomicity.

## Decision memo

The full decision memo is available in the app at `/decision`. It includes:

- Panel scores and the reasons they are lower than the build team's first view.
- A revised 30/60/90 plan.
- The DutyDesk legal gate.
- The evidence table with cited primary sources.
- Known limits and what would need to change before funding.

## Sample data

All seed records are samples. They use names such as "Sample CA specialist A" and domains such as `example.invalid`. They exist to make the workflows usable immediately. They are not customers, revenue, or endorsements.

## Known limits

- No external code or security review has been performed.
- No real customer, broker, bank, lab, or expert has been contacted or signed.
- StateProof has four scenarios and needs more state-diff verifiers and a paid pilot.
- BenchLedger needs an executable RTL gold set with testbenches and a verifiable supply source.
- Attest needs AI-vendor buyers or a 2027 bank model-risk buyer.
- DutyDesk needs a licensed broker design partner and counsel-approved fee structure.
- Team roles, SSO, billing, and external model or filing integrations are not implemented.
- SQLite limits the app to one writer at a time.

## License

No license is included in this repository. Add one before public reuse or distribution.
