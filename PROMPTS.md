# CineVerse AI Development Log (`PROMPTS.md`)

This document records the AI-assisted implementation, upgrades, verification, and architectural decisions for **CineVerse**.

---

## Phase 1: Initial Frontend Completion & Timestamp Verification

- Inspected Neon PostgreSQL (`TimeZone = GMT`) vs Node `pg` (`+05:30`) `TIMESTAMP WITHOUT TIME ZONE` parsing for `Hold.createdAt` / `Hold.expiresAt` and built `frontend/src/utils/time.js` to normalize the `-330` minute offset cleanly for accurate 2-minute countdowns.
- Built core booking flows: Authentication, Movie Details, 60-seat auditorium, 10s live seat polling, 2-minute countdown, idempotent `POST /api/bookings/confirm` (`Idempotency-Key`), QR digital tickets, and Booking History + Cancellation.

---

## Phase 2: Real-World 12-Movie Catalogue & Backend Suite

- Built `backend/src/utils/seedCatalog.js` and `backend/tests/api.test.mjs` (Vitest + Supertest).
- Enriched `seat.controller.js` and `booking.service.js` with movie poster/metadata fields.

---

## Phase 3: OMDb Primary Metadata Integration & Runtime Schedule Verification

- Implemented `backend/src/services/omdb.service.js` using `OMDB_API_KEY` from `backend/.env` (redacting `apikey=` from error logs).
- Synced 12/12 real-world Telugu, Hindi, and English titles with 0 missing posters and reconciled 40 upcoming show `endTime` values to real OMDb runtimes (`146m`–`204m`) with >= 30-minute cleaning intervals.
- Removed Vite DevTools configuration from `frontend/vite.config.js`.

---

## Phase 4: Luxury Black & Metallic Gold Cinema Redesign

1. **Backup & Secret Hygiene**:
   - Added root `.gitignore` excluding `**/.env`, `.env.*`, `**/node_modules/`, and `**/dist/` while preserving `.env.example`.
   - Created a secret-free pre-redesign backup of `frontend/src`, `frontend/index.html`, and `frontend/vite.config.js` outside the workspace scratch path.
2. **Luxury Design System (`frontend/index.html`, `frontend/src/index.css`, `frontend/src/App.css`)**:
   - Deep black (`#080808`), card surfaces (`#141414`), metallic gold (`#D4AF37`), champagne (`#F5E6C8`), white (`#FFFFFF`), muted (`#A3A3A3`).
   - Editorial serif typography (`Playfair Display`) for headings paired with modern sans-serif (`Plus Jakarta Sans`) for UI, pricing, and booking details.
3. **Pages & Components Redesigned**:
   - `Navbar.jsx`, `Home.jsx`, `MovieCard.jsx`, `MovieDetails.jsx`, `SeatMap.jsx` (realistic SVG cinema chairs & Row F winged recliners), `SeatBooking.jsx` (two-column checkout), `TicketModal.jsx` (perforated black & gold QR admission pass), `Bookings.jsx`, `Login.jsx`, and `Footer.jsx`.

---

## Phase 5: Snovasys Hackathon Upgrade (Organiser Studio, Active Holds & G1–G5 Hardening)

- **Schema & Migration (`backend/prisma/migrations/20261202130000_organiser_and_invariants/migration.sql`)**:
  - Added `ORGANISER` to PostgreSQL `Role` enum (`ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'ORGANISER'`).
  - Added nullable `createdBy` ownership columns on `"Movie"` and `"Show"`.
  - Added PostgreSQL `CHECK` constraint `ShowSeat_state_consistency_chk` enforcing exact seat state integrity (`AVAILABLE` / `HELD` / `BOOKED`).
- **Organiser Provisioning & Event Creation**:
  - Built `backend/src/utils/provisionOrganiser.js` (`npm run provision:organiser`) and optional constant-time invite-code registration (`POST /api/auth/organiser/register`).
  - Built `backend/src/services/organiser.service.js`, `organiser.controller.js`, `organiser.routes.js`, and `frontend/src/pages/OrganiserDashboard.jsx` supporting configurable capacities (`10`–`200`), server-validated pricing, `FOR UPDATE` screen locking, 30-minute overlap checks, and single-transaction seat generation.
- **Active Holds & Checkout Resume**:
  - Added authenticated `GET /api/holds` (`holdService.listUserHolds`) returning server-computed `remainingMs` (`EXTRACT(EPOCH FROM ("expiresAt" - clock_timestamp())) * 1000`), seats, and totals.
  - Upgraded `frontend/src/pages/Bookings.jsx` with **Active Holds**, **Confirmed Bookings**, and **Cancelled Bookings** sections/tabs, live countdown timers, **Continue Booking** checkout resume (`/shows/:id?holdId=...`), and **Cancel Hold**.
- **Inventory Invariant & Concurrency Suite**:
  - Extended `backend/tests/api.test.mjs` to 11 integration and concurrency tests covering all 22 required scenarios and verifying `available + held + booked === capacity` after every operation.

---

## AI Mistakes, Corrections and Verification

### 1. `TIMESTAMP WITHOUT TIME ZONE` Skew in Hold Countdown
- **Original AI-generated suggestion or implementation**: Earlier client countdown logic subtracted `Date.now()` directly from `new Date(hold.expiresAt)`.
- **What was incorrect**: Neon PostgreSQL runs in `GMT` and writes `clock_timestamp()` into `TIMESTAMP(3) WITHOUT TIME ZONE` (`Hold.createdAt`, `Hold.expiresAt`), whereas Node `pg` parses `TIMESTAMP WITHOUT TIME ZONE` in the host's local timezone (`+05:30`), shifting serialized ISO timestamps by `-330` minutes (`-5h 30m`) and causing the client timer to show `00:00` immediately.
- **How the issue was discovered**: Direct PostgreSQL timezone inspection (`SHOW TIMEZONE` vs `clock_timestamp()::timestamp`) and live `/api/holds` response testing.
- **Technical correction**: Computed server-authoritative `remainingMs` (`GREATEST(0, FLOOR(EXTRACT(EPOCH FROM ("expiresAt" - clock_timestamp())) * 1000))::int`) directly inside PostgreSQL in `hold.service.js` (`createHold`, `listUserHolds`, `getHold`), backed by `frontend/src/utils/time.js` skew calibration fallback.
- **Test or evidence confirming the correction**: Live API verification script (`Normalized remaining (s): 120 | Clock: 02:00`) and Vitest suite (`task-569`, 11/11 passed).
- **Whether the correction was AI-generated or manually implemented**: AI-generated technical fix.
- **Participant review and understanding**: *[Participant to complete: verify countdown across page reload and document understanding of PostgreSQL `TIMESTAMP WITHOUT TIME ZONE` vs `clock_timestamp()`]*

### 2. Overlap Query Timezone Mismatch in `createEvent`
- **Original AI-generated suggestion or implementation**: In `backend/src/services/organiser.service.js`, the overlap check cast query parameters as `$2::timestamptz` and `$3::timestamptz` when comparing against `"Show"."startTime"` and `"Show"."endTime"`.
- **What was incorrect**: `"Show"."startTime"` and `"Show"."endTime"` are `TIMESTAMP(3) WITHOUT TIME ZONE` columns populated by `pg` in Node's local wall-clock time (`+05:30`), while Neon's session `TimeZone` is `GMT`. Comparing `TIMESTAMP WITHOUT TIME ZONE` against `::timestamptz` caused PostgreSQL to promote `"Show"."startTime"` as `GMT`, shifting the comparison by 5h 30m and letting an overlapping show (`14:15Z` after `12:00Z + 120m`) succeed with HTTP `201`.
- **How the issue was discovered**: Caught automatically when Vitest test `"allows an organiser to create an event, enforces capacity, prevents overlaps, and exposes it in browsing"` failed with `AssertionError: expected 201 to be 409`.
- **Technical correction**: Changed the parameter casts in `backend/src/services/organiser.service.js` to `$2::timestamp` and `$3::timestamp` so both sides of the comparison use the identical `TIMESTAMP WITHOUT TIME ZONE` wall-clock frame.
- **Test or evidence confirming the correction**: Re-ran `npm.cmd test` (`task-569`) — the overlap check returned HTTP `409` and the test passed.
- **Whether the correction was AI-generated or manually implemented**: AI-generated technical fix.
- **Participant review and understanding**: *[Participant to complete: review `organiser.service.js` overlap query and verify 30-minute cleaning buffer logic]*

### 3. Missing Lazy Expiry on Read Endpoints (`GET /shows/:id/seats`, `GET /movies/:id/shows`)
- **Original AI-generated suggestion or implementation**: `seat.controller.js` (`getShowSeats`) and `movie.controller.js` (`getMovieShows`) queried `"ShowSeat"` directly, relying solely on the 5-second background interval in `expiry.service.js`.
- **What was incorrect**: Between background worker ticks or in environments where the background interval is not running (such as `supertest(app)` integration tests or serverless cold starts), expired holds (`expiresAt <= clock_timestamp()`) remained in `HELD` status on read.
- **How the issue was discovered**: Code inspection during the G2 (Automatic hold expiry) and G5 (Exact inventory reconciliation) audit.
- **Technical correction**: Added `await expireHolds()` before reading seat inventory in `getShowSeats` (`seat.controller.js`), `getMovieShows` (`movie.controller.js`), `listUserHolds` (`hold.service.js`), and `getOrganiserContext` / `listOrganiserEvents` (`organiser.service.js`).
- **Test or evidence confirming the correction**: Confirmed by Vitest test `"enforces concurrent confirmation idempotency, key mismatch rejection, ownership isolation, and expiry rejection"` (`task-569`), where an expired hold was immediately released on `GET /api/shows/:id/seats` without the background worker running.
- **Whether the correction was AI-generated or manually implemented**: AI-generated technical fix.
- **Participant review and understanding**: *[Participant to complete: review lazy expiry + worker defence-in-depth]*

### 4. Windows IPv6 DNS Timeout & Test Fixture Cleanup Ordering
- **Original AI-generated suggestion or implementation**: `backend/src/config/db.js` relied on default OS DNS resolution order with `connectionTimeoutMillis: 10000`, and the initial `afterAll` hook in `backend/tests/api.test.mjs` attempted to delete `Show` rows by `movieId` before clearing `Hold`/`Booking` references.
- **What was incorrect**: On Windows Node.js, Neon's IPv6 address was attempted before IPv4, causing intermittent 10-second TCP handshake timeouts under concurrent tests; and out-of-order cleanup triggered PostgreSQL `RESTRICT` foreign-key errors (`Show_movieId_fkey`, `Hold_showId_fkey`) if an earlier test failed mid-flight.
- **How the issue was discovered**: Observed `Connection terminated due to connection timeout` and `update or delete on table "Show" violates RESTRICT` in `vitest run` logs (`task-515`, `task-522`).
- **Technical correction**: Configured `dns.setDefaultResultOrder("ipv4first")`, `connectionTimeoutMillis: 30000`, and `keepAlive: true` in `backend/src/config/db.js`, and ordered `afterAll` cleanup strictly by foreign-key dependencies in `backend/tests/api.test.mjs`.
- **Test or evidence confirming the correction**: Re-ran `npm.cmd test` (`task-569`) — all 11/11 tests and `afterAll` teardown completed cleanly with exit code `0`.
- **Whether the correction was AI-generated or manually implemented**: AI-generated technical fix.
- **Participant review and understanding**: *[Participant to complete: review `db.js` pool settings and FK teardown order]*

### 5. OMDb Key URL Handling
- **Original AI-generated suggestion or implementation**: `backend/src/services/omdb.service.js` sent `process.env.OMDB_API_KEY` verbatim as the `apikey` query parameter.
- **What was incorrect**: When `OMDB_API_KEY` in `backend/.env` held the full OMDb activation URL (`http://www.omdbapi.com/?i=...&apikey=...`), OMDb returned HTTP `401 Invalid API key!`.
- **How the issue was discovered**: Observed `HTTP 401` during `npm run seed:catalog` (`task-296`) and inspected key shape safely without logging the secret.
- **Technical correction**: Added `resolveOmdbApiKey()` in `backend/src/services/omdb.service.js` to extract the `apikey` parameter when a URL is provided, alongside `sanitizeErrorMessage()` to redact `apikey=` in error logs.
- **Test or evidence confirming the correction**: `npm.cmd run seed:catalog` (`task-305`) synced 12/12 movies with 0 missing posters (all HTTP 200).
- **Whether the correction was AI-generated or manually implemented**: AI-generated technical fix.
- **Participant review and understanding**: *[Participant to complete: verify `OMDB_API_KEY` handling and secret redaction]*

---

## Participant Manual Corrections & Reflections

> *Use this section to record any manual adjustments, UI checks, deployment steps, and personal interview takeaways performed after AI assistance.*

- **Manual UI / Deployment Adjustments**:
  - `[TODO — Document any manual changes or deployment configuration updates performed by the participant]`
- **Manual End-to-End Browser Verification**:
  - `[TODO — Document manual Chrome/mobile verification of registration, organiser event creation, active holds countdown, checkout, QR ticket, and cancellation]`
- **Key Architectural Takeaways for Review**:
  - `[TODO — Summarize in your own words how G1–G5 guarantees are enforced across PostgreSQL, Express, and React]`
