# Sinkmora

A competitive memory and perception game. Each dive has seven rounds, and each round tests how well you see, hear and remember. Accuracy from 0 to 100 becomes depth: **10 m per point, so 1,000 m for a perfect round and 7,000 m for a perfect dive.**

Before you launch publicly, read **[LEGAL.md](LEGAL.md)**. The code, art and sound are original and every library is permissively licensed. The name "Sinkmora" was picked to avoid every conflict a search could find; see section 2 for how, and for the cheap steps to lock it in.

---

## Quick start (local)

You need Node.js 22 or newer. Docker and PostgreSQL are optional.

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. That runs the game server on port 8787 and the Vite dev client on port 5173, with `/api` and `/ws` proxied to the server.

To play multiplayer on one machine, open a second browser profile or a private window. Each one becomes a separate player. Create a room in one window and paste the invite link into the other.

### Production build on your machine

```bash
npm run build      # builds client/dist and server/dist
npm start          # one Node process serves the game, API and WebSocket on :8787
```

Open **http://localhost:8787**.

---

## Saving progress

| Mode | When it's used | Notes |
|---|---|---|
| **Local JSON file** | `DATABASE_URL` is not set | Saves to `server/data/dev-db.json`. Writes are atomic (temp file + rename) and debounced, and the file is flushed on shutdown. Use it for local development and single-machine play. Delete the file to reset everything. |
| **PostgreSQL** | `DATABASE_URL` is set | Use this for anything shared or deployed. Tables are created automatically on startup (`server/schema.sql` has the same SQL for manual setup). Profile updates run in a `SELECT … FOR UPDATE` transaction, so simultaneous rewards can't overwrite each other. |

### Setting up PostgreSQL

```bash
# with Docker
docker run -d --name sinkmora-db -e POSTGRES_USER=sinkmora -e POSTGRES_PASSWORD=sinkmora -e POSTGRES_DB=sinkmora -p 5432:5432 postgres:16

# then, in .env (copy .env.example)
DATABASE_URL=postgres://sinkmora:sinkmora@localhost:5432/sinkmora
```

Any hosted Postgres works (Neon, Supabase, Render, Railway, RDS…). If it requires SSL, add `?sslmode=require` to the URL or set `PGSSL=true`. The app needs permission to run `CREATE EXTENSION pgcrypto` once. If your host forbids that, run `server/schema.sql` as an admin first.

## Environment variables

Everything is optional. See `.env.example`. Both `npm run dev` and `npm start` read a `.env` file in the project root automatically.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8787` | Server port |
| `DATABASE_URL` | empty | PostgreSQL connection string. Empty means the local JSON file is used. |
| `PGSSL` | `false` | Force SSL for Postgres |
| `DATA_FILE` | `server/data/dev-db.json` | Location of the local save file |
| `RECONNECT_GRACE_SEC` | `90` | How long a disconnected player keeps their seat mid-dive |
| `GUEST_RATE_LIMIT` | `10` | New accounts per IP per minute |
| `TRUST_PROXY` | `false` | Set to `true` behind a load balancer so rate limits see real IPs |
| `CORS_ORIGIN` | empty | Only needed if the client is hosted on a different domain |
| `VITE_API_URL` | empty | Build-time setting for that split setup: the server's URL |
| `TIME_SCALE` | `1` | Multiplies every game timer. Tests use 0.04. Leave it at 1. |

---

## Deploying

The game is **one Node process** that serves the built client, the REST API and the WebSocket on a single port. Any host that runs Node and allows WebSockets will work.

**Any Node host (Render, Railway, Fly.io, a VPS):**

- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Environment: set `DATABASE_URL` to a Postgres instance. Also set `TRUST_PROXY=true` if the host puts a proxy in front, which most do.
- Health check path: `/api/health`
- Run **one instance**. Live rooms are held in memory (see Unfinished below). Saved progress lives in Postgres and survives restarts and redeploys.

**Docker:**

```bash
docker compose up --build    # game + Postgres, then open http://localhost:8787
```

The plain `Dockerfile` builds a single image you can push to any container host.

**Serverless platforms (Vercel, Netlify functions)** won't work for the game server, because they don't keep WebSockets open. You can host the static client there, with the server elsewhere, using `VITE_API_URL` + `CORS_ORIGIN`.

---

## Testing

```bash
npm test            # 26 core tests + 13 server tests (includes real PostgreSQL)
npm run typecheck   # strict TypeScript across all three packages
```

The server's PostgreSQL tests start an embedded Postgres automatically. To use your own database instead, set `DATABASE_URL_TEST`.

### What was verified, and how

| # | Requirement | Status | How |
|---|---|---|---|
| 1 | All six challenge modes work | ✅ | Played through the UI in headless Chrome at desktop and phone sizes. Every type appeared and was answered. Server tests also play every type. |
| 2 | Accuracy calculations correct | ✅ | CIEDE2000 matches 8 published reference pairs (Sharma et al. 2005) to 4 decimal places. Every mode scores a perfect answer at exactly 100 across all 7 difficulty levels. Near answers score above far ones. |
| 3 | Depth calculations correct | ✅ | `depth = round(10 × accuracy)`, checked against the 95/85/70/50/20 examples. Totals are recomputed and checked against round history. |
| 4 | Seven-round games finish | ✅ | UI and server tests. |
| 5 | Solo works with no other player | ✅ | UI and server tests. |
| 6 | Multiple players can join a room | ✅ | Two real browsers: invite link → lobby → ready → start. |
| 7 | Identical multiplayer prompts | ✅ | Server test compares full challenge data. Two-browser test compares what's on screen. |
| 8 | Timers stay synchronized | ✅ | Server sends absolute deadlines and clients correct for clock offset. Test asserts identical deadlines for both players. |
| 9 | Bots submit legitimate answers | ✅ | Bots produce answers from the challenge data, which go through the same validator and scorer as human answers. 900 simulated rounds per level. Bot totals are checked against their round history. |
| 10 | Results calculated on the server | ✅ | Test submits a wrong answer with a fake `accuracy: 100` attached. The fake score is ignored. Malformed and late answers are rejected. |
| 11 | Rematch | ✅ | Server test: a new game starts with totals reset. |
| 12 | Progression saves | ✅ | JSON file reloaded after a restart. Postgres tested end to end, including concurrent updates. |
| 13 | Daily resets correctly | ✅ | Seed is the UTC date. Everyone on the same date gets identical prompts (test). Streak logic tested across consecutive days, repeat plays and gaps. |
| 14 | Mobile controls | ✅ | Full dive in a touch-enabled 390×844 viewport. |
| 15 | No decorative buttons | ✅ | Every button is wired to an action. |
| 16 | No missing assets | ✅ | No external images or audio. Fonts are bundled. The production build loads with no 404s. |
| 17 | No critical console errors | ✅ | Zero console errors or page errors across the solo, mobile and multiplayer browser runs. |

**Not verified here:** Safari and Firefox (only Chrome was automated), what the sound actually sounds like (audio was checked to run without errors, not listened to), the Docker image (Docker wasn't available in the build environment), and load testing with many concurrent rooms.

---

## How it plays

| Challenge | Player does | Scored by | Gets harder by |
|---|---|---|---|
| Color Recall | Rebuilds the color with hue / saturation / brightness sliders | ΔE2000 in CIELAB | Shorter viewing (5s → 1.6s); muted, darker colors |
| Pattern Recall | Paints a grid from a palette | Exact cell = 1; right place, wrong color = 0.6 + 0.4 × color similarity; wrong extra cells cost 0.6 | Grid 3×3 → 5×5, 2 → 5 colors, 4 → 13 filled cells, closer hues |
| Gradient Guess | Sets the color and position of each stop | Mean ΔE2000 over 25 evenly spaced samples | 2 → 4 stops, inset end stops, shorter viewing |
| Sound Memory | Tunes sliders to each pitch (log scale), with limited replays | Mean error in cents | 1 → 3 tones, shorter tones, fewer replays. **Visual mode** in Settings shows pitch as bar height. |
| Sequence Memory | Taps signals back in order | Edit distance | Length 3 → 9, faster flashes, 4 → 9 pads, shared hues late on |
| Visual Estimate | Angle, % filled, length ratio, area ratio | Absolute error | Rotated figures, circles and triangles (area ≠ height), less viewing time |

Every mode turns its natural error into a 0–100 score with the same curve, `100·exp(−(error/scale)^1.5)`. Each mode has its own `scale`, chosen so that being noticeably off lands at a similar score in every mode. Submitting fast earns nothing; only accuracy counts.

**Bots** (easy / medium / hard) average about 52 / 76 / 94% accuracy. Each bot forms a noisy "memory" of the challenge and submits it as an answer. Bots use their own random stream, so they can't change the prompts or affect anyone else's score.

**Depth zones:** Sunlit Reef 0–2,000 m, Twilight 2,000–5,000 m, Midnight 5,000–10,000 m, Abyss 10,000–20,000 m, Unknown 20,000 m+.
- During a dive the ocean follows that dive's depth. A dive maxes out at 7,000 m, so it reaches the Midnight Zone at most.
- The menu shows your **lifetime** depth. That's how players reach the Abyss and the Unknown.

**Pearls** are earned only, never bought:
- finishing a dive: 10 + 1 per 250 m
- a personal best: 25
- the daily dive: 40, plus a streak bonus
- each new themed category: 20
- a multiplayer win: 15
- 11 achievements

Pearls buy outfits, trails, companions and profile frames. Titles come from milestones, and badges from achievements.

## Project structure

```
shared/   Game rules, shared by client and server
  src/challenges.ts   seeded generation for all 6 types × 7 difficulties
  src/scoring.ts      validation and official scoring (CIEDE2000, cents, edit distance…)
  src/bots.ts         bot answer models and roster
  src/progression.ts  zones, catalog, achievements, titles, rewards
  src/protocol.ts     WebSocket message types
  src/brand.ts        product name (change here if you rename)
server/   Node + Express + ws
  src/rooms.ts        server-authoritative rooms, timers, bots, reconnection
  src/app.ts          REST API, auth, rate limits, WebSocket wiring
  src/store/          PostgreSQL store and local JSON store
  test/               integration tests (WebSocket clients, Postgres)
client/   React + TypeScript + Tailwind + Framer Motion (Vite)
  src/components/     ocean scene (canvas), original SVG art, depth rail, UI kit
  src/challenges/     reference / input / reveal UI for each challenge
  src/screens/        menu, setup, practice, rooms, lobby, game, results, collection…
  src/lib/            WebSocket client and clock sync, Web Audio engine, store
```

**Security:**
- Login tokens are 256-bit random values; only their SHA-256 hash is stored.
- Every message is validated, and players can't send more than 40 WebSocket messages per second.
- Payloads are capped at 32 KB, and room codes use crypto-random characters.
- Scores are only ever computed on the server, and late or duplicate submissions are rejected.

## Unfinished / known limitations

- **Accounts are guest accounts tied to one browser.** Clearing site data loses access. There's no email or OAuth login, no account recovery or transfer, and no delete-account button.
- **No Redis.** Live rooms live in a single server's memory, so you can't run multiple instances, and a restart ends dives in progress (saved progress is unaffected).
- **Name moderation** is a hook (`BLOCKED_NAME_TERMS`) with an empty list.
- **Bots stay off global leaderboards** on purpose. They appear in lobbies and room standings only, so they can't push real players down the rankings.
- **Daily dive** can be replayed. Your best run counts, and the streak and reward are paid once per UTC day.
- **Cheating:** scores can't be faked, but a technical player could read the target from network traffic during the memorize phase. Every memory game that shows players the target has this limit.
- **Accessibility:** keyboard and focus states work, reduced motion is supported, and Sound Memory has a visual mode. A full screen-reader pass hasn't been done.
- Not tested in Safari or Firefox, in Docker, or under load (see Testing above).
