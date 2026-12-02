# CineVerse — Cinema Ticket Booking Demonstration Platform

CineVerse is a full-stack cinema ticket booking web application built with **React + Vite**, **Node.js + Express**, and **Neon PostgreSQL (Prisma schema + `pg`)**.

> **Demonstration Disclaimer:** CineVerse is a portfolio/demonstration platform featuring simulated showtimes and simulated payments. It does not represent real theatre availability, real payment processing, or valid venue admission tickets.

---

## Features

- **Real-World Movie Catalogue (Telugu, Hindi, English)**
  - Powered primarily by **OMDb API** (`OMDB_API_KEY`) for actual movie posters, IMDb ratings, genres, plots, release dates, and runtimes across 12 titles:
    - Telugu: *Pushpa 2: The Rule*, *Kalki 2898 AD*, *Devara: Part 1*, *Salaar: Part 1 – Ceasefire*
    - Hindi: *Jawan*, *Animal*, *Pathaan*, *Stree 2*
    - English: *Interstellar*, *Oppenheimer*, *Dune: Part Two*, *Avengers: Endgame*
  - Repeatable, non-destructive synchronization script (`npm run seed:catalog`) that updates existing PostgreSQL records without creating duplicates or deleting bookings.
- **Demo Cinema Showtimes & 60-Seat Inventory**
  - Non-overlapping showtime scheduling across existing screens using actual movie runtimes plus a 30-minute cleaning interval.
  - Every show contains 60 seats (`A`–`F`, `1`–`10`): Regular (`₹150`), Premium (`₹250`), and Recliner (`₹350`).
- **Live Reservations, 2-Minute Countdown & Idempotent Checkout**
  - PostgreSQL row-level locking (`FOR UPDATE`) prevents concurrent double-booking.
  - 120-second backend-enforced seat holds with automatic expiry worker (`expiry.service.js`) and client-side DB-to-Node timezone skew normalization (`frontend/src/utils/time.js`).
  - Idempotent booking confirmation (`POST /api/bookings/confirm` with `Idempotency-Key` header).
- **Digital Ticket Pass & Booking History**
  - Electric-blue and black perforated ticket pass with movie poster, QR code (`qrcode.react`), Print / Save as PDF support, and self-serve booking cancellation with automatic seat recovery.

---

## Environment Configuration

### 1. Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env` and configure:
- `DATABASE_URL` — Neon PostgreSQL connection string
- `PORT` — Default `5001`
- `JWT_SECRET` — Random secret (minimum 32 characters)
- `HOLD_TTL_SECONDS` — Default `120`
- `FRONTEND_URL` — Default `http://localhost:5173`
- `OMDB_API_KEY` — Activated OMDb API key from [OMDb API](https://www.omdbapi.com/apikey.aspx) (raw 8-character key or OMDb query URL containing `apikey=...`)
- `TMDB_ACCESS_TOKEN` / `TMDB_API_KEY` *(optional)* — Only used as secondary artwork/backdrop fallback if configured

### 2. Frontend (`frontend/.env`)
Copy `frontend/.env.example` to `frontend/.env`:
```env
VITE_API_URL=http://127.0.0.1:5001/api
```

> **Security:** Keep `DATABASE_URL`, `JWT_SECRET`, `OMDB_API_KEY`, and optional `TMDB_*` credentials strictly in `backend/.env` (excluded via `.gitignore`). Never log or expose API keys in frontend code or GitHub.

---

## Running Locally

### Backend
```bash
cd backend
npm install
npm run seed:catalog   # Syncs OMDb metadata, posters, runtimes, and non-overlapping showtimes
npm start              # Starts API on http://127.0.0.1:5001
```

### Frontend
```bash
cd frontend
npm install
npm run dev            # Starts Vite dev server on http://localhost:5173
```

---

## Testing & Build Verification

### Backend Integration & Concurrency Tests
```bash
cd backend
npm test
```
Tests health, 12-movie OMDb metadata & poster presence, 60-seat inventory, zero overlapping screen schedules (including 30-min cleaning buffer), concurrent seat hold race protection, idempotent booking confirmation, booking cancellation seat recovery, and hold expiry.

### Frontend Lint & Production Build
```bash
cd frontend
npm run lint
npm run build
```

---

## Attribution

Movie metadata, IMDb ratings, runtimes, and posters are provided by the [OMDb API](https://www.omdbapi.com/) for demonstration purposes.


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
