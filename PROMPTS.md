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
   - Preserved `vite.config.js` without Vite DevTools.
3. **Pages & Components Redesigned**:
   - `Navbar.jsx`: Gold CineVerse crest logo, Home, Movies, My Bookings, expandable inline movie search, Kadapa venue selector, user profile badge, gold Sign In button, sticky header, and mobile drawer.
   - `Home.jsx` & `MovieCard.jsx`: Compact black-and-gold featured movie hero carousel with prominent `2:3` poster, arrows, indicators, and play/pause; filter strip; and separate collections (*Now Showing — Demo Screenings*, *Telugu Cinema*, *Bollywood*, *Hollywood*, *All Movies*) with 4–5 portrait `2:3` poster cards per row on desktop and hover zoom.
   - `MovieDetails.jsx`: Editorial dark stage without stretched vertical backdrops, large left-aligned poster, movie details, horizontal date selector, theatre/screen details, gold-outlined showtime buttons, live available seat counts, and tier pricing.
   - `SeatMap.jsx` & `SeatBooking.jsx`: Realistic SVG cinema chair silhouettes (backrests, armrests, and winged luxury Recliner chairs in Row `F`), golden-lit curved screen, central aisle, 60 seats (`A`–`F` × `1`–`10`), charcoal/gold/amber/grey-`×` seat states, compact sticky booking summary, and a two-column luxury checkout layout with simulated payment notice, 2-minute countdown, idempotent confirmation, and cancellation.
   - `TicketModal.jsx`: Black and metallic gold perforated digital admission pass with actual movie poster, CineVerse branding, QR code on a clean white frame, explicit demonstration ticket notice, and Print / Save as PDF.
   - `Bookings.jsx`: Compact horizontal booking cards with poster thumbnails, status badges, View Ticket, Cancel Booking with accessible confirmation modal dialog, and empty-state design.
   - `Login.jsx`: Two-column luxury authentication layout with real movie poster triptych, dark glass form, gold CTA buttons, password toggle, validation, and redirect support.
   - `Footer.jsx`: Demonstration disclaimer and OMDb API attribution.
