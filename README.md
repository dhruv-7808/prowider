# Prowider - Lead Generation & Automatic Distribution System

A small but functional version of a lead-routing platform: customers submit a service
enquiry, and the system automatically identifies and allocates it to the correct
providers under fixed business rules, fair rotation, strict monthly quotas, and real
concurrency.

**Live demo:** https://prowider-jade.vercel.app
**Repository:** https://github.com/dhruv-7808/prowider
**Stack:** Next.js 16 (App Router) + TypeScript, PostgreSQL (Neon) via Prisma 6, Tailwind CSS.

---

## 1. Running it locally

```bash
npm install
# .env needs DATABASE_URL (Postgres), TEST_TOOLS_SECRET and PAYMENT_WEBHOOK_SECRET - see .env.example
npx prisma migrate dev   # creates the schema
npm run db:seed          # creates the 3 services + 8 providers
npm run dev
```

Open:
- `/request-service` - the public customer enquiry form
- `/dashboard` - all 8 providers, live-updating
- `/test-tools` - the protected testing panel (asks for `TEST_TOOLS_SECRET`)

## 2. Database design

| Model | Purpose |
|---|---|
| `Service`, `Provider`, `ProviderService` | Static catalog: 3 services, 8 providers, which services each offers. |
| `Lead` | One customer enquiry. `@@unique([mobile, serviceId])` is the actual enforcement of the "same number can't submit the same service twice" rule - at the DB level, so it holds under concurrent requests, not just in application code. |
| `LeadAssignment` | One (lead, provider) pairing. `@@unique([leadId, providerId])` makes "a provider never receives the same lead twice" a DB-level guarantee. |
| `PendingAllocation` | A slot that *could not* be filled without breaking a rule (mandatory provider over quota/inactive, or rotation pool exhausted), with the reason recorded. Never silently backfilled with the wrong provider. |
| `RotationCursor` | One row per service's rotation pool (`SERVICE_1_POOL` etc), storing the last index picked. This is what makes "fair rotation" survive an app restart - it's a DB row, not an in-memory counter. |
| `Notification` | Simulates emailing a provider about a new lead. Tracks `PENDING / SENT / FAILED` + attempt count, independent of the `LeadAssignment` it belongs to - a failure here can never lose or duplicate the underlying assignment. |
| `Subscription`, `PaymentEvent` | One `Subscription` per provider (`NONE/PENDING/ACTIVE/FAILED`). `PaymentEvent.eventId` is unique - this is the idempotency key for the payment webhook. |

## 3. Lead distribution rules

| Service | Mandatory (always) | Rotation pool (fair, persisted) |
|---|---|---|
| Service 1 | Provider 1 | 2 of Providers 2, 3, 4 |
| Service 2 | Provider 5 | 2 of Providers 6, 7, 8 |
| Service 3 | Providers 1 & 4 | 1 of Providers 2, 3, 5, 6, 7, 8 |

Every lead is assigned to exactly 3 providers. If a mandatory provider is inactive or
out of quota, that slot is **not** silently given to someone else - it's recorded as a
`PendingAllocation` with a human-readable reason, resolvable later (manually, or once
the provider's quota resets) from `/test-tools`.

## 4. How concurrency is handled

This is the part the assignment cares about most, so here is the actual mechanism,
not just "we used a transaction":

- **Duplicate enquiries.** The `(mobile, serviceId)` unique index on `Lead` is the only
  real guard - if two identical requests race, Postgres accepts one `INSERT` and
  rejects the other with a unique-violation (`P2002`), which we translate into a 409.
  No amount of "check then insert" in application code can race-proof this; the unique
  index is what actually does it.

- **Quota enforcement.** Each provider slot is claimed with one atomic, conditional
  statement:
  ```sql
  UPDATE "Provider"
  SET "leadsUsedThisMonth" = "leadsUsedThisMonth" + 1
  WHERE code = $1 AND active = true AND "leadsUsedThisMonth" < "monthlyQuota"
  RETURNING id, name
  ```
  The eligibility check and the increment happen as a single indivisible operation on
  the database itself - there is no "read the count, then decide, then write" gap for
  two concurrent requests to both slip through. Only one request can ever get the row
  back; the other sees 0 rows and falls back to recording a `PendingAllocation`.

- **Fair rotation under concurrency.** The round-robin cursor for a service's pool is a
  single DB row, locked with `SELECT ... FOR UPDATE` before it's walked. That serializes
  the pool-walk for one service to one request at a time, so two concurrent requests
  for the same service can never pick the same rotation slot or skip one.

- **No deadlocks.** Providers are always touched in the same fixed order for a given
  service: the mandatory list first (a constant array, same order every time), then the
  rotation pool (already serialized per service by the cursor lock above). Two
  transactions that both touch an overlapping provider (e.g. Provider 1, mandatory for
  both Service 1 and Service 3) always reach it in the same relative order, which rules
  out the classic "lock A then B vs lock B then A" deadlock cycle.

- **All-or-nothing.** The lead insert, every assignment, every pending-allocation
  record, and the lead's final status are written in one `$transaction`. If anything
  in it fails, the whole lead is rolled back - there is no state where a lead exists
  with only some of its slots decided.

Verified directly (not just reasoned about) by firing 20 real concurrent submissions
at `/api/test-tools/generate-bulk` against the live Neon database and checking
afterwards: zero providers over quota, zero duplicate `(lead, provider)` assignments,
zero duplicate `(mobile, service)` leads, and `assignments + pendingAllocations ===
leads * 3` exactly - no lead was left half-processed.

## 5. Webhook security & idempotency

`POST /api/webhook/payment-success` simulates a payment gateway callback.

- **Signature verification.** The request body is signed with HMAC-SHA256 using a
  shared secret (`PAYMENT_WEBHOOK_SECRET`), sent as `x-webhook-signature`. The
  signature is checked against the **raw** request body (not the re-parsed/
  re-serialized object, which can reorder keys and silently break a valid signature)
  using a constant-time comparison (`crypto.timingSafeEqual`). A bad or missing
  signature is rejected with 401 before any database write happens.

- **Idempotency.** `PaymentEvent.eventId` has a unique DB constraint. The handler
  tries to `INSERT` the `PaymentEvent` row **first**, inside the same transaction that
  would flip the subscription to `ACTIVE` and reset the quota. If that insert hits the
  unique constraint, this is a replay of an event already processed - the handler
  returns `200 { duplicate: true }` and changes nothing else. This is why a payment
  gateway retrying its webhook (a very common real-world behavior) can never reset a
  provider's quota twice.

- **Failed payments** are recorded with their own `PaymentEvent` and move the
  subscription to `FAILED`, but never touch the provider's quota.

- The subscription **never** activates from the frontend alone - `/api/subscribe` only
  ever creates/updates a row in `PENDING` state. Only the signed webhook can move it to
  `ACTIVE`.

## 6. API reference

| Method & Path | Purpose |
|---|---|
| `POST /api/leads` | Public. Submits a customer enquiry and triggers allocation. |
| `GET /api/providers` | All 8 providers with quota/usage/subscription summary. |
| `GET /api/providers/:code/leads?query=&service=&page=&pageSize=` | Paginated, searchable, filterable leads for one provider. |
| `GET /api/leads/recent?since=<ISO timestamp>` | Polled by the dashboard for live updates. |
| `POST /api/subscribe` | Creates/refreshes a `PENDING` subscription for a provider. |
| `POST /api/webhook/payment-success` | Signed gateway callback; `{ providerCode, eventId, status: "success"\|"failed" }`, header `x-webhook-signature`. |
| `POST /api/test-tools/generate-lead` | **Protected** (`x-test-secret`). Generates one random lead. |
| `POST /api/test-tools/generate-bulk` | **Protected**. `{ count }` - fires that many lead submissions concurrently with `Promise.allSettled`. |
| `POST /api/test-tools/simulate-payment` | **Protected**. Drives the real webhook endpoint over HTTP with `{ providerCode, result, duplicate?, invalidSignature? }`. |
| `GET/POST /api/test-tools/pending-allocations`, `/retry-allocation` | **Protected**. Inspect & retry pending slots. |
| `GET/POST /api/test-tools/retry-notification` | **Protected**. List/retry failed provider notifications. |
| `POST /api/test-tools/toggle-provider` | **Protected**. Activate/deactivate a provider, to demonstrate the pending-allocation rule. |

"Protected" routes require header `x-test-secret: <TEST_TOOLS_SECRET>` - this is what
stops an ordinary visitor from activating subscriptions or running tests; the
`/test-tools` page itself asks for this key once and keeps it in `sessionStorage`.

## 7. Error handling & recovery (Feature 7)

A lead and its `LeadAssignment` rows are committed in the core transaction
**regardless** of whether the follow-up "email the provider" step succeeds. That
notification is a separate, best-effort step after the commit: if it fails, only its
`Notification` row is marked `FAILED` with the error message - the lead and its
assignment are untouched. Retrying (`/api/test-tools/retry-notification`) just re-runs
the send against the same `Notification` row; it can never create a second
`LeadAssignment` for the same (lead, provider) pair, because nothing about retry
touches the assignment table at all.

## 8. Why polling instead of WebSockets/SSE for live updates

The dashboard polls `/api/leads/recent` (and `/api/providers`) every few seconds
instead of using a persistent WebSocket/SSE connection. On Vercel's stateless
serverless functions, an in-memory pub/sub or a long-lived connection can't reliably
reach every instance that might be handling a given client - it would look correct in
local dev and silently fail in production. A DB-backed "since" cursor is slightly less
instant, but it is guaranteed correct after a real deployment, which is what this
assignment is actually graded on.
