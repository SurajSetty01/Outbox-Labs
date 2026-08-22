# Email Job Scheduler

A scheduling service and dashboard for sending email at scale. Emails are accepted over an API, persisted in Postgres, scheduled as BullMQ delayed jobs, and delivered over SMTP under per-sender rate limits. The system survives a restart — including a completely wiped Redis — without losing jobs, shifting their send times, or sending anything twice.

Built for the ReachInbox / Outbox Labs full-stack assignment.

**Stack:** TypeScript · Express · BullMQ · Redis · PostgreSQL (Prisma) · Nodemailer · Next.js 15 · Tailwind CSS · Docker Compose

---

## Contents

- [Running it](#running-it)
- [Environment variables](#environment-variables)
- [Ethereal setup](#ethereal-setup)
- [Architecture](#architecture)
  - [How scheduling works](#how-scheduling-works)
  - [How persistence on restart is handled](#how-persistence-on-restart-is-handled)
  - [How rate limiting and concurrency are implemented](#how-rate-limiting-and-concurrency-are-implemented)
  - [Idempotency](#idempotency)
  - [Data model](#data-model)
- [API](#api)
- [Features implemented](#features-implemented)
- [Verified behaviour](#verified-behaviour)
- [Assumptions and trade-offs](#assumptions-and-trade-offs)

---

## Running it

Requires Node 20+ and Docker.

```bash
# 1. Postgres + Redis
docker compose up -d

# 2. Backend — http://localhost:4000
cd backend
cp .env.example .env
# set JWT_SECRET (the command to generate one is in the file)
npm install
npm run prisma:migrate
npm run dev

# 3. Frontend — http://localhost:3000
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

Sign in with any email and a password of at least 8 characters — the login form doubles as sign-up, which is what the Figma's "or sign up through email" implies. Google sign-in works once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set.

### The worker

`RUN_WORKER_INLINE=true` (default) hosts the BullMQ worker inside the API process, which is the simplest way to run the project. To scale sending separately, set it to `false` and run the worker on its own:

```bash
cd backend
npm run dev          # API only
npm run dev:worker   # worker — run as many as you like
```

Both entry points run restart reconciliation on boot and coordinate only through Redis and Postgres, so multiple workers are safe.

### Other commands

```bash
npm run loadtest -- --count 1000 --delay 2 --hourly 200   # behaviour under load
npm run smtp:verify                                       # check SMTP credentials connect
npm run reset:demo -- --yes                               # clear campaigns and mail
npm run prisma:studio                                     # browse the database
```

---

## Environment variables

Everything affecting throughput is configurable. Full list in [`backend/.env.example`](backend/.env.example).

| Variable | Default | Purpose |
|---|---|---|
| `WORKER_CONCURRENCY` | `5` | Jobs one worker handles in parallel |
| `MIN_DELAY_BETWEEN_EMAILS_MS` | `2000` | **Minimum 2 seconds between sends from the same sender** |
| `MAX_EMAILS_PER_HOUR_PER_SENDER` | `200` | Per-sender ceiling per clock hour |
| `MAX_EMAILS_PER_HOUR_GLOBAL` | `1000` | Deployment-wide ceiling per clock hour |
| `QUEUE_LIMITER_MAX` / `QUEUE_LIMITER_DURATION_MS` | `10` / `1000` | Queue-wide cap on how fast jobs may start |
| `JOB_MAX_ATTEMPTS` / `JOB_BACKOFF_MS` | `3` / `15000` | Retry policy on SMTP failure |
| `MAX_RESCHEDULES` | `48` | Cap on hourly-limit deferrals per email |
| `ETHEREAL_AUTO_PROVISION` | `true` | Provision Ethereal mailboxes on first sign-in |
| `ETHEREAL_SENDER_COUNT` | `3` | Size of the auto-provisioned sender pool |
| `RUN_WORKER_INLINE` | `true` | Host the worker inside the API process |

The compose screen also exposes **Delay between 2 emails** and **Hourly Limit** per campaign. The effective limit is the tightest of the campaign value, the sender's own override, and the deployment default.

---

## Ethereal setup

Nothing to configure. With `ETHEREAL_AUTO_PROVISION=true`, the API requests throwaway Ethereal mailboxes the first time an account signs in and stores them as that account's sender pool. Three are created by default so per-sender rate limiting is actually observable.

Every delivered message returns an `ethereal.email` preview URL, surfaced in the UI as **View on Ethereal** on the mail detail page. Ethereal is a trap server: it accepts and renders mail but never relays it, so nothing reaches a real inbox.

To use your own mailboxes instead, set `ETHEREAL_AUTO_PROVISION=false` and provide `SMTP_SENDERS`. The pool is provider-agnostic — the same scheduler, worker and limiter run against any SMTP host:

```env
ETHEREAL_AUTO_PROVISION=false
SMTP_SENDERS=[{"user":"alex@yourdomain.com","pass":"...","name":"Alex","host":"smtp.hostinger.com","port":465}]
```

```bash
npm run smtp:verify                                  # connects and authenticates?
npm run smtp:verify -- --send you@example.com        # deliver a real test message
npm run senders:sync -- --email you@example.com --replace
```

If Ethereal cannot be reached at provisioning time, the service falls back to a local stream transport so the pipeline still runs end to end without network access.

---

## Architecture

```
browser ──▶ Next.js (3000) ──▶ Express API (4000) ──┬──▶ PostgreSQL   source of truth
                                                    └──▶ Redis        BullMQ queue + rate counters
                                                             │
                                                     BullMQ worker ──▶ SMTP
```

The governing idea: **Postgres is the source of truth, Redis is a disposable execution layer.** Every scheduled email is a row in `email_jobs` carrying its own `scheduledAt` and `status`. The BullMQ delayed job is just a timer pointing at that row. If Redis is wiped, the timers are rebuilt from Postgres exactly.

### How scheduling works

`POST /api/campaigns` computes a concrete delivery timestamp for every recipient before anything is queued, honouring both the requested spacing and the hourly cap ([`queue/plan.ts`](backend/src/queue/plan.ts)):

```
cursor = startAt
for i in 0..N-1:
    t = max(cursor, startAt + i * delayBetweenMs)
    while the clock-hour window containing t is full:
        t = start of the next clock hour
    slot[i] = t
    cursor = t + delayBetweenMs
```

Windows are aligned to clock hours (`floor(t / 1h)`) so the plan and the runtime counters agree on where a boundary falls.

Pre-shaping rather than dumping N jobs at `startAt` means the dashboard can show each recipient's real ETA immediately, ordering is deterministic across restarts, and 1000 emails aimed at one instant do not produce 1000 rejected limiter round-trips — they are already spread across future hours.

Rows are then written to Postgres inside a transaction, and only afterwards handed to BullMQ as delayed jobs. If the process dies between the two, the rows exist as `SCHEDULED` and the reconciler enqueues them on the next boot.

**No cron is used anywhere** — no `crontab`, no `node-cron`, no `agenda`, and no polling loop that scans for due work.

### How persistence on restart is handled

`reconcileSchedule()` ([`queue/reconcile.ts`](backend/src/queue/reconcile.ts)) runs on every boot of the API and of the standalone worker, before the server accepts traffic:

1. Rows stuck in `PROCESSING` with a `lockedAt` older than five minutes belonged to a worker that died mid-send, so they are reset to `SCHEDULED`.
2. Every non-terminal row is paged through and checked against Redis by its `queueJobId`.
3. Missing jobs are re-added with `delay = max(0, scheduledAt - now)`.

This covers all three failure shapes:

| Scenario | Outcome |
|---|---|
| API or worker restarted, Redis intact | Jobs already present, nothing re-added |
| Redis flushed or replaced | Every pending job rebuilt from Postgres |
| Worker killed mid-send | Stale locks reclaimed and retried |

Rows already marked `SENT` are never revisited, so a restart cannot re-send. Each row keeps its own `scheduledAt`, so future emails fire at their original time rather than restarting from zero. Redis is additionally configured with `appendonly yes`, but correctness does not depend on that.

### How rate limiting and concurrency are implemented

Four independent controls, all configurable:

| Control | Enforced by |
|---|---|
| Worker concurrency | BullMQ `concurrency` option |
| Queue-wide start rate | BullMQ `limiter` option |
| Minimum gap between sends, per sender | Redis Lua script |
| Emails per clock hour, per sender and global | Redis Lua script |

With `WORKER_CONCURRENCY=5`, five jobs evaluate the limits simultaneously. A read-then-write in JavaScript would let all five observe "199 used" and overshoot the cap. `acquireSendSlot()` ([`queue/rateLimiter.ts`](backend/src/queue/rateLimiter.ts)) therefore evaluates all three constraints and consumes the slot inside a single Lua script, which Redis runs atomically.

Counters live in Redis keyed by `rl:sender:<id>:<hourWindow>` and `rl:global:<hourWindow>` — never in process memory — so they are shared correctly across every worker thread, process and instance.

**When a limit is hit, jobs are deferred rather than dropped or failed.** The worker computes how long until a slot frees, adds a small `sequence`-derived offset so jobs bounced in the same millisecond return in their original order, updates `scheduledAt`, increments `rescheduleCount`, then calls `job.moveToDelayed()` and throws `DelayedError` — which tells BullMQ the run neither succeeded nor failed, so no retry attempt is consumed. `MAX_RESCHEDULES` is a backstop against a job being deferred forever.

The mail detail page shows a **"Deferred N× by the hourly limit"** badge, so throttling is visible in the UI rather than only in logs.

Under load, the two cases behave as follows. **1000+ emails scheduled for the same time:** pre-shaping spreads them across as many clock hours as the cap requires before anything is queued, so the queue never holds a thundering herd. **The rate limit would be exceeded:** plans for separate campaigns are computed independently and can collide on a shared sender; the runtime limiter catches the overflow and defers the losers into the next window, in order.

### Idempotency

Four layers, outermost first:

1. **`Idempotency-Key` header** on `POST /api/campaigns`. Replaying the same key with the same payload returns the original campaign; the same key with a different payload is rejected with `409`.
2. **`@@unique([campaignId, recipientEmail])`** — the database cannot hold the same recipient twice in one campaign.
3. **Deterministic BullMQ job id** — `queueJobId` equals the `email_jobs` primary key, and BullMQ refuses to add a job whose id already exists. This is what makes the reconciler safe to run repeatedly.
4. **Status gate and conditional claim** in the worker — it returns early if the row is already `SENT` or `CANCELLED`, and claims work with `UPDATE ... WHERE id = ? AND status NOT IN ('SENT','CANCELLED','PROCESSING')`, so exactly one worker can move a row into `PROCESSING`.

Layer 4 is the durable one: BullMQ frees a job id once a completed job is removed, so the database status is the real guard. Each message also carries an `X-Entity-Ref-ID` header so an upstream MTA could collapse an accidental duplicate.

### Data model

```
User ─┬─< Sender ──< Campaign ──< EmailJob
      ├─< Campaign
      └─< EmailJob
```

- **User** — Google `sub` and/or a bcrypt password hash.
- **Sender** — one SMTP identity. Rate limits are keyed on this.
- **Campaign** — one compose-and-schedule action: subject, body, `startAt`, `delayBetweenMs`, `hourlyLimit`.
- **EmailJob** — one row per recipient, carrying its own `scheduledAt`, `status`, `attempts`, `rescheduleCount`, `queueJobId`, and the resulting `messageId` and `previewUrl`.

`EmailStatus`: `SCHEDULED → QUEUED → PROCESSING → SENT | FAILED | CANCELLED`. The dashboard tabs map onto status sets — Scheduled is `SCHEDULED | QUEUED | PROCESSING`, Sent is `SENT | FAILED`.

---

## API

Session is an httpOnly cookie. For Postman or curl, use a cookie jar or take a bearer token from `GET /api/auth/token`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/auth/config` | Whether Google sign-in is configured |
| `GET` | `/api/auth/google` | Redirect into Google's consent screen |
| `GET` | `/api/auth/google/callback` | OAuth callback, sets the session cookie |
| `POST` | `/api/auth/login` | Email + password; `allowSignup` creates unknown accounts |
| `POST` | `/api/auth/logout` | Clear the session |
| `GET` | `/api/auth/me` | Current user |
| `GET` | `/api/senders` | Sender pool, provisioned on first call |
| `POST` | `/api/campaigns/parse-recipients` | Extract addresses from CSV or text |
| `POST` | `/api/campaigns` | **Schedule a campaign.** Accepts `Idempotency-Key` |
| `GET` | `/api/campaigns/:id` | Campaign plus per-status counts |
| `POST` | `/api/campaigns/:id/cancel` | Cancel everything not yet sent |
| `GET` | `/api/emails?tab=scheduled\|sent` | Mailbox list, with search and paging |
| `GET` | `/api/emails/counts` | Sidebar badge counts |
| `POST` | `/api/emails/:id/cancel` | Cancel one pending email |
| `GET` | `/health` | Liveness, checks Postgres and Redis |
| `GET` | `/api/stats` | Queue depth and current-hour rate-limit usage |
| `POST` | `/api/reconcile` | Re-run restart recovery on demand |

Scheduling a campaign:

```bash
curl -s -c cookies.txt -X POST localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"demo12345","allowSignup":true}'

curl -s -b cookies.txt -X POST localhost:4000/api/campaigns \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: demo-1' \
  -d '{"subject":"Hello {{first_name}}",
       "bodyHtml":"<p>Hi {{name}}, this is a test.</p>",
       "recipients":["a@example.com","b@example.com"],
       "delayBetweenSeconds":5,
       "hourlyLimit":100}'
```

The response includes a `schedule.perWindow` breakdown showing exactly how the hourly cap spread the campaign. Merge tags available in the subject and body: `{{name}}`, `{{first_name}}`, `{{email}}`, `{{sender_name}}`, `{{sender_email}}`.

---

## Features implemented

### Backend

| Requirement | Where |
|---|---|
| Accept scheduling requests via API | `routes/campaign.routes.ts` |
| Store in a relational DB | Postgres via Prisma, `prisma/schema.prisma` |
| Schedule with BullMQ delayed jobs, no cron | `queue/plan.ts`, `queue/scheduler.ts` |
| Send via Ethereal SMTP | `mailer/transport.ts` |
| Multiple senders | `mailer/provision.ts`, three provisioned per account |
| Survive restart at the correct times, no re-sends | `queue/reconcile.ts` |
| Configurable worker concurrency | `worker/emailWorker.ts` |
| Safe under parallel execution | Atomic Lua plus conditional DB claim |
| Minimum delay between sends | `queue/rateLimiter.ts`, 2s default |
| Emails per hour, per sender and global | Redis counters keyed by hour window |
| Limits configurable, nothing hardcoded | `config/env.ts` |
| Rate limiting safe across workers and instances | Redis-backed, no in-memory counts |
| Over-limit jobs delayed, order preserved | `moveToDelayed` plus `DelayedError` |
| Idempotency | Four layers, described above |

### Frontend

| Requirement | Notes |
|---|---|
| Real Google OAuth login | Authorization-code flow with a CSRF `state` nonce |
| Email and password login | The Figma's "or sign up through email" path |
| Redirect to dashboard after login | With `returnTo` support |
| Name, email and avatar shown | Account chip, with a monogram fallback |
| Logout | Account chip dropdown |
| Scheduled and Sent tabs | With live counts |
| Compose New Email | Full page, matching the Figma |
| Subject and body | Rich-text editor with the Figma's toolbar |
| Upload CSV of leads, show detected count | Parsed server-side |
| Start time, delay, hourly limit | Send Later popover plus numeric fields |
| Scheduled list: email, subject, time, status | Sorted soonest first |
| Sent list: email, subject, sent time, status | Plus the Ethereal preview link |
| Loading states | Shaped skeletons rather than spinners |
| Empty states | Distinct per tab, plus a no-search-results state |
| Error handling | Toasts, inline messages, retry |
| Reusable components, DRY | `components/{ui,layout,mail,compose}` |
| TypeScript | `strict` and `noUncheckedIndexedAccess`, all API types declared |

Beyond the brief: `Idempotency-Key` support, a `/api/stats` endpoint exposing live queue depth and rate-limit consumption, `POST /api/reconcile` to demonstrate recovery without a restart, per-recipient merge tags, cancelling a single email or a whole campaign, an offline SMTP fallback, and a load-test harness with invariant assertions.

---

## Verified behaviour

**Restart with Redis wiped.** Four emails were scheduled roughly 70 seconds out. The backend was killed and Redis emptied with `FLUSHALL`, so recovery had to come purely from Postgres.

```
schedule reconciliation complete
  scanned: 4   reQueued: 4   staleReclaimed: 0   overdue: 0

restart1@example.com | scheduled 14:36:04 | sent 14:36:08
restart2@example.com | scheduled 14:36:12 | sent 14:36:13
restart3@example.com | scheduled 14:36:20 | sent 14:36:21
restart4@example.com | scheduled 14:36:29 | sent 14:36:30

duplicate rows: 0
```

All four fired at their original times. The five emails sent before the restart were not re-sent.

**A thousand emails aimed at one instant.**

```
$ npm run loadtest -- --count 1000 --delay 2 --hourly 200

  planned in 1ms
  span : 3.88 hours across 5 clock-hour window(s)

    15:00Z  200  ########################################
    16:00Z  200  ########################################
    17:00Z  200  ########################################
    18:00Z  200  ########################################
    19:00Z  200  ########################################

  no window exceeds the hourly cap : PASS
  ordering is monotonic            : PASS
  smallest gap between two sends   : 2.0s (requested 2s)
```

Persisting and enqueueing those 1000 rows takes about 670ms.

**Rate limiting on a same-instant burst.** Six emails scheduled with `delayBetweenSeconds: 0` and an identical `startAt`, so all six were planned for the same millisecond and only the runtime limiter stood between them and a simultaneous blast:

```
b1@example.com  15:24:27.658   deferred: 0
b3@example.com  15:24:28.924   deferred: 2
b2@example.com  15:24:29.764   deferred: 1
b4@example.com  15:24:31.038   deferred: 3
b5@example.com  15:24:33.151   deferred: 4
b6@example.com  15:24:35.371   deferred: 5

sent: 6 of 6   (none dropped, none failed)
```

The deferral counts form a clean staircase in recipient order, which only happens if all six were serialised against a single two-second gate. Total span was about 11.5 seconds for six emails.

Note that the minimum gap is enforced when a send is *initiated*, not when SMTP completes, so `sentAt` deltas are not the right metric to read — the first two sends above paid roughly 3.7 seconds of TLS handshake and authentication while later ones reused a pooled connection.

---

## Assumptions and trade-offs

- **Attachments are not implemented.** The paperclip appears in the Figma and is rendered, but disabled — there is no upload pipeline behind it.
- **Starring is local UI state.** The control is in the design, but no persisted field was specified for it.
- **One campaign sends from one sender.** The pool and per-sender limits are real, but round-robin distribution of a single campaign across several senders is not implemented; the compose screen picks one `From`.
- **The per-sender minimum gap is shared across campaigns.** If two campaigns use the same sender with different delays, the worker applies the larger of the deployment floor and that campaign's delay. Conservative, but a slow campaign does not force its spacing onto a faster one.
- **A rate-limit slot is consumed on attempt, not on success.** If SMTP then fails the slot is burned. This matches how real providers count, and avoids a refund path that repeated failures could exploit.
- **The rich-text editor uses `document.execCommand`.** Formally deprecated but implemented everywhere, dependency-free, and it emits the simple inline HTML that email clients actually render.
- **Search uses `ILIKE`.** Fine at this scale; a production deployment would want a trigram or full-text index.
- **Page containers are responsive rather than fixed.** The Figma exports are fixed-width captures, so their outer margins scale with the designer's window rather than being design tokens. Component geometry — the login card and its fields, the sidebar, the 64px row pitch, status chips, compose field rows — is reproduced to within a pixel. The page shell instead uses one shared gutter capped at 1600px, so the header and content align at any width instead of leaving a narrow column stranded on a large display.
