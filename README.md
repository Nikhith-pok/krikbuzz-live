# Krikbuzz Live — Real-Time Cricket Match Centre with AI

A zero-dependency, mobile-first real-time cricket match centre built for Node.js 22.5+/24+ (`node:sqlite` + native RFC 6455 WebSocket hub + PWA frontend).

## Quick Start

```bash
node server/index.js
```

Open **http://localhost:3000** in your browser.
*(No `npm install` required — runs on Node built-ins alone!)*

### Optional Environment Variables (`.env`)
Copy `.env.example` to `.env` to customize:
- `PORT=3000`
- `GEMINI_API_KEY=` — Enables Gemini (`gemini-2.5-flash`) for ball commentary, Ask the Match Q&A, chat moderation, and innings summaries. **Even without an API key, every AI feature runs cleanly via the deterministic grounded engine and safety guardrails.**
- `REDIS_URL=redis://localhost:6379` — Enables zero-dependency RESP2 pub/sub cross-instance WebSocket fan-out (G1). See `docker-compose.yml` for a 2-instance setup.
- `ADMIN_EMAIL=admin@krikbuzz.live` / `ADMIN_PASSWORD=Admin@123` — Seeded admin account.

## Run Tests

```bash
node --test tests/unit.test.js   # Unit tests (auth, cricket rules, scoring, moderation, grounding, rate limit)
node tests/contract.test.js      # Full API contract test suite
node tests/load-ws.test.js       # 50 concurrent WebSocket fan-out (<1s) + reconnect replay test
```

## API Contract

| Endpoint | Auth | Description |
|---|---|---|
| `GET /api/health` | Public | Returns `{ "status": "ok" }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` → `{ token, user }` (always assigns `role: "fan"`) |
| `POST /api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET /api/matches` | Public | List matches with live scorecard snapshots (includes `demo`) |
| `GET /api/matches/:id/balls?since=<seq>` | Public | `{ balls: [...] }` strictly after `seq`, ordered by `seq ASC` |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Replays missed balls in order, then streams live `{ type: "ball", seq }` |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`); locks when over starts; 1 per fan per over |
| `GET /api/matches/:id/leaderboard` | Public | Live ranked prediction leaderboard (10 exact, 3 adjacent) |
| `POST /api/matches/:id/chat` | Bearer | `{ text }`; 5 msgs / 10s (`429`), AI moderation blocks abuse (`422`) |
| `POST /api/matches/:id/ask` | Public/Optional | `{ question }` → `{ answer, grounded, refused, source }` |
| `POST /api/matches/:id/simulate` | Admin only | Simulates next ball (`401` unauth, `403` fan, `201` admin) |

## Feature Checklist
- **M1 Auth & roles**: scrypt salted hashing, HMAC-SHA256 JWT, server-enforced `fan` & `admin` roles.
- **M2 Live feed & scorecard**: Monotonic integer `seq`, persistent SQLite WAL storage, legal-balls-only overs (`wides`/`noballs` do not advance overs), accurate CRR/RRR/extras/batting/bowling tables.
- **M3 Realtime + replay**: Native RFC 6455 WebSocket hub, <100ms fan-out to 50+ clients, ordered catch-up replay with live-event buffering and dedupe.
- **M4 Predictions & leaderboard**: `0-5`, `6-10`, `11+` buckets, locked at over start, `UNIQUE(match_id, cycle, user_id, innings, over)` anti-double-prediction constraint, auto-scoring (`10`/`3`/`0`) when the over completes, live WS leaderboard updates.
- **M5 Fan chat**: Realtime broadcast, sliding-window rate limiter (`5 / 10s` → HTTP `429`), AI moderation blocking abuse (`422`) before persistence or broadcast.
- **M6 AI**: Non-blocking one-line commentary per ball (`commentary` event follows `ball` event asynchronously); grounded "Ask the match" with numeric verifier and explicit refusal for out-of-scope questions.
- **M7 Product quality**: Mobile-first responsive dark UI, loading skeletons, offline/error states, keyboard arrow tabs, `aria-live` score & chat regions, focus outlines.
- **G1 Redis pub/sub scaling**: Built-in RESP2 Redis pub/sub bridge (`server/hub.js`) + `docker-compose.yml` for 2 instances.
- **G2 AI innings summary**: 3 grounded highlights broadcast automatically when an innings completes.
- **Bonus features**:
  1. **PWA offline scorecard**: `manifest.json` + `sw.js` Service Worker + cached last scoreboard.
  2. **Browser wicket notifications**: Bell toggle using Web Notification API.
  3. **Voice "Ask the match"**: Mic button powered by Web Speech API (`en-IN`).

## Walkthrough Q&A

### 1. How does a reconnecting fan get every missed ball without duplicates or gaps?
Each ball has a strictly increasing integer `seq` stored in SQLite (even across looping `demo` cycles). On reconnect, the client connects to `/ws?matchId=demo&since=<lastSeq>`. The hub immediately puts that client in `syncing` state:
1. Any live balls broadcast while replay runs are appended to `entry.pendingLive` instead of being sent early.
2. SQLite is queried for `WHERE match_id = ? AND seq > ? ORDER BY seq ASC`, sending each missed ball with `replay: true` and advancing `entry.lastSentSeq`.
3. `pendingLive` is sorted by `seq` and drained for any ball with `seq > lastSentSeq`.
4. The client flips to `live` state and receives `{ type: "sync_complete", lastSeq, replayed }`.

### 2. How do you stop the AI from inventing stats?
Three layers work together:
1. **Canonical Facts Sheet**: Every Q&A and commentary prompt receives a structured JSON computed strictly from persisted SQLite deliveries (`server/cricket.js` → `buildFactsSheet`).
2. **Pre-LLM Refusal Guardrail**: Questions asking about weather, player career history, betting odds, ball speed, or future predictions are refused immediately before calling the LLM.
3. **Post-LLM Numeric Grounding Verifier**: Every number extracted from an LLM response is checked against the allowed numeric set derived from the Facts Sheet (`verifyNumbersGrounded`). If any ungrounded number appears, the response falls back to our deterministic grounded answer engine built directly from SQLite.

### 3. What breaks first at 100,000 concurrent fans (and how to fix it)?
1. **Single-node SQLite write lock & single-process WS memory/CPU**: At 100k open sockets, one Node process hits file-descriptor/RAM limits and JSON-serialization fan-out time (~1–3s). Fix: shard WebSocket edge gateways behind an L4/L7 load balancer (e.g., Envoy/NGINX) using Redis pub/sub (or Kafka/NATS) for fan-out, and move authoritative state to Postgres + read replicas.
2. **Reconnect "thundering herd"**: After a stadium network blip, 100k clients hit `?since=<seq>` at once. Fix: serve historical ball chunks via CDN-cached immutable range snapshots (`/balls?from=1&to=100`), add jittered exponential backoff on reconnects, and cache hot replay windows in Redis sorted sets (`ZRANGEBYSCORE`).
3. **Per-ball `scorecard` payload size**: Sending full batting/bowling tables inside every ball amplifies egress bandwidth. Fix: send tiny delta ball events (`~250 bytes`) on the hot path and compute the scorecard on the client (or broadcast pre-serialized snapshots once per over).

---

## Test Logins

| Role | Email | Password | Capabilities |
|---|---|---|---|
| **Admin** | `admin@krikbuzz.live` | `Admin@123` | All fan features + `POST /api/matches/:id/simulate`, `simulator` pause/resume/next-over |
| **Fan (Quick 1-Click)** | `arjun@krikbuzz.live` | `FanPass@123` | Over predictions, leaderboard, moderated fan chat, Ask the Match |
| **Fan (Sign Up)** | *Any new email* | *Min 6 chars* | Server always enforces `role: "fan"` on `/api/auth/signup` |

## Feature Status

| Requirement | Status | Implementation |
|---|---|---|
| M1 Auth & RBAC (`fan` / `admin`) | ✅ Complete | `server/auth.js` (`scrypt` + HMAC-SHA256 JWT), `401`/`403` enforced on server |
| M2 Sequenced live feed & scorecard | ✅ Complete | `server/cricket.js` + `server/db.js` (legal-balls-only overs, CRR, RRR, extras, FOW) |
| M3 WebSocket fan-out (<1s) & replay | ✅ Complete | `server/ws-server.js` + `server/hub.js` (50 clients: avg 27ms, ordered `?since=<seq>` replay) |
| M4 Over predictions & leaderboard | ✅ Complete | `0-5`, `6-10`, `11+`, locked at over start, `UNIQUE` constraint, `10`/`3`/`0` auto-scoring |
| M5 Fan chat, rate limit & AI mod | ✅ Complete | 5 msgs / 10s (`429`), AI + guardrail moderation (`422`) before save/broadcast |
| M6 AI commentary & grounded Q&A | ✅ Complete | Non-blocking ball commentary; `buildFactsSheet` + numeric verifier + refusal guardrail |
| M7 Mobile-first UI & accessibility | ✅ Complete | Purple/violet/lavender Cricbuzz-style PWA, loading/error/offline states, ARIA & keyboard tabs |
| G1 Redis pub/sub scaling (2 nodes) | ✅ Complete | Zero-dep RESP2 bridge in `server/hub.js` + `docker-compose.yml` |
| G2 AI innings summary (3 highlights) | ✅ Complete | Auto-generated & broadcast on innings completion |
| Bonus: PWA offline + Wicket alerts + Voice | ✅ Complete | `public/sw.js`, Web Notification API, Web Speech API (`en-IN`) |
| Extra: Multi-match hub, Schedules, Tables | ✅ Complete | 9 simultaneous live matches, flags/emojis, Player Modal, Schedules, WTC/IPL/BBL/SA20/WPL & ICC Rankings |

## AI Usage Log
- **Architecture, coding, and testing:** Built with AI coding assistance (Gemini Hydrogen / Antigravity) to scaffold the zero-dependency Node.js 24 server, RFC 6455 WebSocket hub, SQLite WAL schema, cricket rules engine, PWA frontend, and automated unit/contract/50-client load tests.
- **Runtime AI features (`server/ai.js`):** Uses Google Gemini (`gemini-2.5-flash` via REST when `GEMINI_API_KEY` is set) with a deterministic grounded engine and numeric verification fallback for ball commentary, Ask the Match Q&A, chat moderation, and innings summaries.
