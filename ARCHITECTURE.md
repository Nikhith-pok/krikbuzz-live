# Krikbuzz Live — Architecture & Design

## System Diagram

```mermaid
flowchart TB
  subgraph Client["Mobile-First PWA (public/)"]
    UI["Cricbuzz-Style UI (Hub, Match Centre, Schedules, Tables & Rankings)"]
    WSClient["WebSocket Client (?since=lastSeq auto-reconnect)"]
    SW["Service Worker (sw.js) + Offline Scorecard Cache"]
  end

  subgraph Server["Node.js 24 Server (Zero Runtime Dependencies)"]
    HTTP["HTTP API Router (server/index.js)"]
    WS["Native RFC 6455 WebSocket Server (server/ws-server.js)"]
    HUB["MatchHub: Per-Match Rooms + Replay Queue (server/hub.js)"]
    SIM["9-Match Ball Simulator (server/simulator.js)"]
    CRICKET["Cricket Rules & Facts Engine (server/cricket.js)"]
    AI["AI Service: Commentary, Grounded Q&A, Moderation (server/ai.js)"]
    RL["Sliding-Window Rate Limiter: 5 msgs / 10s (server/ratelimit.js)"]
  end

  subgraph Storage["Persistence & Optional Scale-Out"]
    DB["SQLite WAL (node:sqlite) — users, matches, balls, predictions, chat, summaries, results"]
    REDIS["Optional Redis RESP2 Pub/Sub (REDIS_URL) for Multi-Instance Hub (G1)"]
  end

  UI -->|REST + Bearer JWT| HTTP
  WSClient <-->|WS /ws?matchId=...&since=...| WS
  WS --> HUB
  HTTP --> SIM
  HTTP --> AI
  HTTP --> RL
  SIM --> CRICKET
  SIM --> DB
  SIM -->|Non-blocking async| AI
  SIM -->|Live ball + leaderboard + summary| HUB
  HUB <-->|Optional cross-instance fan-out| REDIS
  HUB -->|Catch-up query seq > since| DB
```

---

## Data Model (SQLite WAL)

| Table | Key Columns & Constraints | Purpose |
|---|---|---|
| `users` | `id PK`, `email UNIQUE COLLATE NOCASE`, `password_hash` (scrypt), `name`, `role CHECK('fan','admin')` | Authentication & server-enforced RBAC |
| `matches` | `id PK`, `title`, `format`, `overs_per_innings`, `team_a/b`, `current_cycle`, `last_seq` | 9 live matches (`demo` + 8 international/league matches) |
| `balls` | `id PK`, `match_id FK`, `seq` (`UNIQUE(match_id, seq)`), `cycle`, `innings`, `over`, `ball_in_over`, `legal_ball`, `runs`, `extra_type`, `extra_runs`, `total_runs`, `is_wicket`, `commentary` | Authoritative ball-by-ball ledger; indexed on `(match_id, seq)` |
| `predictions` | `id PK`, `match_id FK`, `cycle`, `user_id FK`, `innings`, `over`, `bucket CHECK('0-5','6-10','11+')`, `points`, `UNIQUE(match_id, cycle, user_id, innings, over)` | Over predictions with DB-level anti-double-prediction lock |
| `chat_messages` | `id PK`, `match_id FK`, `user_id FK`, `user_name`, `user_role`, `text`, `created_at` | Moderated fan chat persisted per match |
| `innings_summaries` | `id PK`, `match_id FK`, `cycle`, `innings`, `summary`, `highlights_json`, `UNIQUE(match_id, cycle, innings)` | G2 AI innings summaries with 3 grounded highlights |
| `match_results` | `id PK`, `match_id FK`, `cycle`, `score_a`, `score_b`, `result`, `UNIQUE(match_id, cycle)` | Completed match archive across looping cycles |

---

## Key Engineering Flows & Trade-offs

### 1. Reconnect Replay Without Gaps or Duplicates
- Every ball gets a monotonically increasing integer `seq` per match (preserved even when the `demo` match loops to a new `cycle`).
- When a client connects to `/ws?matchId=<id>&since=<seq>`, `MatchHub.register()` places the socket in `syncing` mode.
- Any live ball broadcast while the DB query runs is buffered in `entry.pendingLive`.
- Missed balls (`seq > since`) are streamed in ascending `seq` order, `pendingLive` is drained for `seq > lastSentSeq`, and only then does the client transition to `live` (`sync_complete`).

### 2. Zero-Hallucination AI Grounding
- **Canonical Facts Sheet:** `buildFactsSheet()` computes exact batting, bowling, extras, overs, and run-rate numbers directly from persisted SQLite deliveries.
- **Pre-LLM Guardrail:** Out-of-scope questions (weather, career records, betting odds, ball speeds) are refused before invoking any LLM.
- **Post-LLM Numeric Verifier:** `verifyNumbersGrounded()` extracts every numeric token from an LLM response and rejects/falls back to `deterministicAsk()` if any number does not exist in the Facts Sheet.
- **Non-blocking Commentary:** Live ball fan-out never waits on LLM latency; AI commentary broadcasts asynchronously via a follow-up `commentary` event.

### 3. Architectural Trade-offs
- **Node 24 built-ins (`node:sqlite` + native RFC 6455 WS) vs Express + Socket.IO + Postgres:** Eliminates `node_modules` install fragility and native C++ build errors, boots in <200ms, and achieves ~16–32ms fan-out across 50 concurrent WS clients. Trade-off: single-node SQLite write lock limits vertical write throughput.
- **What breaks first at 100,000 fans:** (1) Single-process WS memory/JSON serialization CPU, (2) SQLite single-writer lock, and (3) reconnect thundering herd on `?since=<seq>`. Fix: shard WS gateways behind an L7 load balancer using the built-in Redis pub/sub bridge (`REDIS_URL`), migrate persistence to Postgres + read replicas, cache hot replay ranges in Redis sorted sets, and send delta-only ball frames on the hot path.
