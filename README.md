# CineVerse — Cinema Ticket Booking Platform

CineVerse is a full-stack cinema ticket booking web application built with **React + Vite**, **Node.js + Express**, and **Neon PostgreSQL (Prisma schema + `pg`)**, featuring a luxury black and metallic gold interface, OMDb movie metadata, organiser event provisioning, server-enforced 120-second seat holds, and idempotent booking confirmation.

> **Demonstration Disclaimer:** CineVerse is a demonstration platform with simulated showtimes and simulated payments. It does not represent actual theatrical availability, real payment processing, or valid venue admission tickets.

---

## Links

- **GitHub Repository:** https://github.com/Manasa123-9/CineVerse
- **Live Frontend (Vercel):** *Configure/update with your Vercel deployment URL after redeploying*
- **Live Backend API (Render):** *Configure/update with your Render service URL after redeploying*

---

## Functionality Overview

### Attendee (`CUSTOMER`) Features
- **Browse & Search Real-World Catalogue**: 12 OMDb-synced Telugu, Hindi, and English films (*Pushpa 2: The Rule*, *Kalki 2898 AD*, *Devara: Part 1*, *Salaar: Part 1 – Ceasefire*, *Jawan*, *Animal*, *Pathaan*, *Stree 2*, *Interstellar*, *Oppenheimer*, *Dune: Part Two*, *Avengers: Endgame*) plus organiser-created screenings.
- **Interactive Cinema Seat Selection**: Realistic SVG cinema chair layout (`A`–`F` × `1`–`10` for 60-seat halls, and dynamic rows for organiser-configured capacities), live availability polling, and tier pricing (Regular `₹150`, Premium `₹250`, Luxury Recliner `₹350`, or organiser-defined pricing).
- **Two-Minute Reservation Countdown & Active Holds**: Server-computed countdown (`remainingMs`), **My Bookings -> Active Holds** view, **Continue Booking** checkout resume preserving the original expiry timestamp, and **Cancel Hold**.
- **Idempotent Checkout & Digital QR Pass**: Protected by `Idempotency-Key` headers + PostgreSQL advisory locks, rendering a perforated black-and-gold digital demonstration ticket (`qrcode.react`) with Print / Save as PDF.
- **Booking History & Self-Serve Cancellation**: View confirmed/cancelled passes with movie posters and cancel upcoming confirmed bookings with automatic seat recovery.

### Organiser (`ORGANISER` / `ADMIN`) Features
- **Protected Organiser Studio (`/organiser`)**: Accessible only to provisioned `ORGANISER` or `ADMIN` accounts (`403 Forbidden` for `CUSTOMER`).
- **Single-Transaction Event Creation**: Create screenings for new events or existing catalogue films with theatre/screen selection, date/time, configurable fixed seating capacity (`10`–`200`), and ticket pricing (`₹50`–`₹5,000`).
- **Overlap & Concurrency Guard**: Locks the target `"Screen"` row `FOR UPDATE`, enforces future start times, prevents overlapping screenings within a 30-minute cleaning buffer, and provisions exact `"ShowSeat"` inventory atomically.

---

## Technology Stack

- **Frontend**: React 19, Vite 8, React Router 7, Axios, Lucide React, `qrcode.react`
- **Backend**: Node.js, Express 5, `pg` (PostgreSQL pool), Prisma 7 (schema & migrations), Zod, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, Helmet, Express Rate Limit
- **Database**: Neon PostgreSQL
- **Metadata Provider**: OMDb API (`OMDB_API_KEY`)
- **Testing & Linting**: Vitest 5, Supertest 7, Oxlint

---

## System Architecture

```text
+-----------------------+         HTTPS / JSON (JWT + Idempotency-Key)        +-------------------------+
|   React + Vite SPA    | --------------------------------------------------> |   Express 5 REST API    |
|  (Vercel / :5173)     |                                                     |    (Render / :5001)     |
+-----------------------+                                                     +------------+------------+
                                                                                           |
                                                                      +--------------------+--------------------+
                                                                      |                                         |
                                                                      v                                         v
                                                        +---------------------------+             +--------------------------+
                                                        |   Neon PostgreSQL (pg)    |             |   OMDb API (Backend)     |
                                                        | - Row locks (FOR UPDATE)  |             | - Posters, ratings, plot |
                                                        | - Advisory xact locks     |             | - Runtimes, release date |
                                                        | - CHECK state constraints |             +--------------------------+
                                                        | - 5s Expiry Worker + Lazy |
                                                        +---------------------------+
```

---

## Database Design

- **Enums**:
  - `Role`: `CUSTOMER`, `ORGANISER`, `ADMIN`
  - `SeatType`: `REGULAR`, `PREMIUM`, `RECLINER`
  - `SeatStatus`: `AVAILABLE`, `HELD`, `BOOKED`
  - `HoldStatus`: `ACTIVE`, `CONFIRMED`, `EXPIRED`, `CANCELLED`
  - `BookingStatus`: `CONFIRMED`, `CANCELLED`
- **Core Tables**: `User`, `Movie` (optional `createdBy`), `Theatre`, `Screen`, `Seat`, `Show` (unique `(screenId, startTime)`, optional `createdBy`), `ShowSeat` (unique `(showId, seatId)` + `ShowSeat_state_consistency_chk`), `Hold`, `Booking` (unique `reference`, unique `holdId`), `BookingSeat`, `IdempotencyKey` (unique `(userId, key)`).
- **Inventory Constraint (`ShowSeat_state_consistency_chk`)**:
  - `AVAILABLE` requires `holdId IS NULL AND bookingId IS NULL`
  - `HELD` requires `holdId IS NOT NULL AND bookingId IS NULL`
  - `BOOKED` requires `bookingId IS NOT NULL AND holdId IS NULL`

---

## API Endpoint Documentation

### Authentication (`/api/auth`)
- `POST /api/auth/register` — Register attendee (`CUSTOMER` enforced server-side)
- `POST /api/auth/organiser/register` — Invite-code organiser registration (enabled only when `ORGANISER_INVITE_CODE` is configured)
- `GET /api/auth/organiser/status` — Returns `{ inviteRegistrationEnabled }`
- `POST /api/auth/login` — Authenticate and receive JWT (`1d` expiry)
- `GET /api/auth/me` — Authenticated user profile

### Movies & Shows (`/api/movies`, `/api/shows`)
- `GET /api/movies` — List all movies with OMDb/organiser metadata
- `GET /api/movies/:id` — Single movie details
- `GET /api/movies/:id/shows` — Upcoming showtimes with lazy expiry and live `capacity`, `availableSeats`, `heldSeats`, `bookedSeats`
- `GET /api/shows/:id/seats` — Show metadata, 60-seat (or custom capacity) seat map, and exact inventory counts after lazy expiry

### Holds (`/api/holds` — Authenticated)
- `GET /api/holds` — List current user's active holds with server-calculated `remainingMs`, seats, and totals
- `POST /api/holds` — Lock 1–10 available seats for 120 seconds (`FOR UPDATE`)
- `GET /api/holds/:id` — Retrieve a specific hold owned by the current user with `remainingMs` & seats
- `DELETE /api/holds/:id` — Cancel an active hold owned by the current user and release seats

### Bookings (`/api/bookings` — Authenticated)
- `POST /api/bookings/confirm` — Confirm hold idempotently (`Idempotency-Key` header required)
- `GET /api/bookings` — List current user's bookings with poster artwork and seat labels
- `DELETE /api/bookings/:id` — Cancel upcoming confirmed booking and return seats to `AVAILABLE`

### Organiser (`/api/organiser` — `ORGANISER` or `ADMIN` role required)
- `GET /api/organiser/context` — List screens, movies, and organiser's events with live inventory & revenue
- `GET /api/organiser/events` — List organiser's scheduled events
- `POST /api/organiser/events` — Create screening event + optional new movie + `capacity` seats inside one transaction
- `DELETE /api/organiser/events/:id` — Remove unbooked/unheld event owned by the organiser

---

## Environment Variables (Names Only — Never Commit Secrets)

### Backend (`backend/.env` — see `backend/.env.example`)
- `DATABASE_URL`
- `PORT` (default `5001`)
- `JWT_SECRET` (minimum 32 characters)
- `HOLD_TTL_SECONDS` (`120`)
- `FRONTEND_URL` (e.g. `http://localhost:5173` or your Vercel URL)
- `OMDB_API_KEY`
- `TMDB_ACCESS_TOKEN` *(optional secondary fallback)*
- `TMDB_API_KEY` *(optional secondary fallback)*
- `ORGANISER_INVITE_CODE` *(optional — enables invite-code organiser signup)*

### Frontend (`frontend/.env` — see `frontend/.env.example`)
- `VITE_API_URL` (`http://127.0.0.1:5001/api` locally, or your Render API `/api` URL in production)

---

## Local Installation, Migrations & Organiser Setup

### 1. Install Dependencies & Apply Migrations
```bash
cd backend
npm install
npx prisma migrate deploy --config prisma7.config.ts
npm run seed:catalog   # Syncs 12 OMDb movies and non-overlapping demo showtimes
```

### 2. Provision an Organiser Account Safely
Run the CLI provisioning script inside `backend/` (creates a new `ORGANISER` or promotes an existing user):
```bash
cd backend
npm run provision:organiser -- --email "organiser@example.com" --password "StrongPassword123!" --name "CineVerse Organiser"
```
*(Alternatively, set `ORGANISER_INVITE_CODE` in `backend/.env` / Render environment variables to enable the invite-code toggle on `/register`.)*

### 3. Start Servers
```bash
# Terminal 1 — Backend
cd backend
npm start

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev
```

---

## Automated Testing & Verification

```bash
# Backend integration, concurrency, and G1-G5 invariant suite
cd backend
npm test
npm audit

# Frontend lint, production build, and audit
cd frontend
npm run lint
npm run build
npm audit
```

---

## Snovasys Guarantees (G1–G5)

- **G1 — No Overselling**: `createHold` wraps seat selection in a PostgreSQL transaction using `SELECT ... FOR UPDATE` ordered by seat ID, conditional `UPDATE "ShowSeat" ... WHERE "status" = 'AVAILABLE'`, and the `ShowSeat_state_consistency_chk` database constraint.
- **G2 — Automatic Hold Expiry**: Enforced by both the 5-second background worker (`expiry.service.js`) and lazy `await expireHolds()` execution across `getShowSeats`, `getMovieShows`, `listUserHolds`, `getHold`, `createHold`, `cancelHold`, and `getOrganiserContext`.
- **G3 — Idempotent Confirmation**: `confirmBooking` acquires `pg_advisory_xact_lock(hashtextextended([userId, key], 0))`, hashes `holdId` into `requestHash`, persists unique `(userId, key)` in `"IdempotencyKey"`, and rejects key reuse across different holds with HTTP `409`.
- **G4 — Owners Only**: Every hold, confirmation, booking, and organiser event modification filters by `req.user.id` / `req.user.role` from the verified JWT + DB lookup; `POST /api/auth/register` hardcodes `'CUSTOMER'`.
- **G5 — Exact Inventory Reconciliation**: Every operation preserves `available + held + booked === capacity` at the seat-row level (`ShowSeat`), verified by database constraints and automated Vitest invariant assertions.

---

## Deployment Instructions (Render & Vercel)

1. **Database Migration (Neon)**: Ensure `20261202130000_organiser_and_invariants` is applied (`npx prisma migrate deploy --config prisma7.config.ts`).
2. **Backend (Render)**:
   - Root directory: `backend`
   - Build command: `npm install && npx prisma migrate deploy --config prisma7.config.ts`
   - Start command: `npm start`
   - Set environment variables: `DATABASE_URL`, `JWT_SECRET`, `OMDB_API_KEY`, `HOLD_TTL_SECONDS=120`, `FRONTEND_URL=<your-vercel-url>`, and optionally `ORGANISER_INVITE_CODE`.
3. **Frontend (Vercel)**:
   - Root directory: `frontend`
   - Build command: `npm run build`
   - Output directory: `dist`
   - Set environment variable: `VITE_API_URL=<your-render-url>/api`.

---

## Known Limitations

- CineVerse uses simulated showtimes and simulated payment methods; QR admission passes are for demonstration only and do not perform cryptographic gate scanning.
- OMDb provides vertical poster imagery rather than wide horizontal backdrops, so background stages use dark black-and-gold cinematic gradients.
- Automated Chrome DevTools browser UI tests require Chrome remote debugging (`DevToolsActivePort`) to be enabled on the local host.

---

## 📸 Application Screenshots

### Homepage
![Homepage](screenshots/02-homepage.png)

### User Registration
![Registration](screenshots/01-registration.png)

### Movie Catalogue
![Movies](screenshots/03-now-showing.png)

### Movie Details and Showtimes
![Movie Details](screenshots/08-movie-details.png)
![Showtimes](screenshots/09-showtimes.png)

### Interactive Seat Selection
![Seat Selection](screenshots/10-seat-selection.png)

### Real-Time Reservation Countdown
![Reservation Timer](screenshots/11-reservation-timer.png)

### Live Seat Availability
![Booked Seats](screenshots/14-booked-seats.png)

### Real-Time Seat Locking
![Held Seats](screenshots/16-held-seats.png)

### Automatic Seat Release
![Released Seats](screenshots/17-released-seats.png)

## 📁 Complete Screenshot Gallery

[View all application screenshots](screenshots/)
