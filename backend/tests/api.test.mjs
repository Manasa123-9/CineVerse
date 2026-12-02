import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const request = require("supertest");
const app = require("../src/app");
const { pool } = require("../src/config/db");
const { expireHolds } = require("../src/services/hold.service");

const REQUIRED_TITLES = [
  "Pushpa 2: The Rule",
  "Kalki 2898 AD",
  "Devara: Part 1",
  "Salaar: Part 1 – Ceasefire",
  "Jawan",
  "Animal",
  "Pathaan",
  "Stree 2",
  "Interstellar",
  "Oppenheimer",
  "Dune: Part Two",
  "Avengers: Endgame",
];

describe("CineVerse Backend Integration & Concurrency Suite", () => {
  const createdUserIds = [];
  let userA;
  let userB;
  let targetShowId;
  let testSeats = [];

  beforeAll(async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const regA = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Vitest User A",
        email: `vitest.a.${suffix}@example.com`,
        password: "Password123!",
      });
    expect(regA.status).toBe(201);
    userA = { token: regA.body.token, id: regA.body.user.id };
    createdUserIds.push(userA.id);

    const regB = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Vitest User B",
        email: `vitest.b.${suffix}@example.com`,
        password: "Password123!",
      });
    expect(regB.status).toBe(201);
    userB = { token: regB.body.token, id: regB.body.user.id };
    createdUserIds.push(userB.id);

    const showsRes = await request(app).get("/api/movies/tmdb-interstellar/shows");
    expect(showsRes.status).toBe(200);
    expect(showsRes.body.shows.length).toBeGreaterThan(0);
    targetShowId = showsRes.body.shows[0].id;

    const seatsRes = await request(app).get(`/api/shows/${targetShowId}/seats`);
    expect(seatsRes.status).toBe(200);
    testSeats = seatsRes.body.seats.filter((s) => s.status === "AVAILABLE");
    expect(testSeats.length).toBeGreaterThanOrEqual(4);
  }, 30000);

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await pool.query(
        `UPDATE "ShowSeat"
         SET "status" = 'AVAILABLE', "bookingId" = NULL, "holdId" = NULL
         WHERE "bookingId" IN (
           SELECT "id" FROM "Booking" WHERE "userId" = ANY($1::text[])
         ) OR "holdId" IN (
           SELECT "id" FROM "Hold" WHERE "userId" = ANY($1::text[])
         )`,
        [createdUserIds]
      );
      await pool.query(
        `DELETE FROM "IdempotencyKey" WHERE "userId" = ANY($1::text[])`,
        [createdUserIds]
      );
      await pool.query(
        `DELETE FROM "BookingSeat"
         WHERE "bookingId" IN (
           SELECT "id" FROM "Booking" WHERE "userId" = ANY($1::text[])
         )`,
        [createdUserIds]
      );
      await pool.query(
        `DELETE FROM "Booking" WHERE "userId" = ANY($1::text[])`,
        [createdUserIds]
      );
      await pool.query(
        `DELETE FROM "Hold" WHERE "userId" = ANY($1::text[])`,
        [createdUserIds]
      );
      await pool.query(
        `DELETE FROM "User" WHERE "id" = ANY($1::text[])`,
        [createdUserIds]
      );
    }
    await pool.end();
  }, 30000);

  it("returns healthy database status", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.database).toBe("connected");
  });

  it("exposes all 12 real-world movies with OMDb metadata and posters across Telugu, Hindi, and English", async () => {
    const res = await request(app).get("/api/movies");
    expect(res.status).toBe(200);

    const byTitle = new Map(res.body.movies.map((m) => [m.title, m]));
    for (const title of REQUIRED_TITLES) {
      const movie = byTitle.get(title);
      expect(movie, `Missing movie ${title}`).toBeTruthy();
      expect(movie.posterUrl).toMatch(/^https?:\/\//);
      expect(movie.rating).toBeGreaterThan(0);
      expect(movie.ratingSource).toBe("OMDb");
      expect(movie.duration).toBeGreaterThan(60);
      expect(movie.genre).not.toBe("Awaiting Metadata Sync");
    }
  });

  it("enforces 60-seat inventory (A-F x 1-10) and tier pricing", async () => {
    const res = await request(app).get(`/api/shows/${targetShowId}/seats`);
    expect(res.status).toBe(200);
    expect(res.body.capacity).toBe(60);
    expect(res.body.seats).toHaveLength(60);
    expect(res.body.show.movieTitle).toBe("Interstellar");

    const regular = res.body.seats.filter((s) => s.type === "REGULAR");
    const premium = res.body.seats.filter((s) => s.type === "PREMIUM");
    const recliner = res.body.seats.filter((s) => s.type === "RECLINER");

    expect(regular).toHaveLength(30);
    expect(premium).toHaveLength(20);
    expect(recliner).toHaveLength(10);
    expect(regular[0].price).toBe(15000);
    expect(premium[0].price).toBe(25000);
    expect(recliner[0].price).toBe(35000);
  });

  it("has zero overlapping screenings on any screen (including 30-min cleaning interval)", async () => {
    const res = await pool.query(
      `SELECT sh."screenId", sh."startTime", sh."endTime", m."duration"
       FROM "Show" sh
       JOIN "Movie" m ON m."id" = sh."movieId"
       ORDER BY sh."screenId", sh."startTime"`
    );

    const byScreen = new Map();
    for (const row of res.rows) {
      const start = new Date(row.startTime).getTime();
      const end = new Date(row.endTime).getTime();
      expect(Math.round((end - start) / 60000)).toBe(row.duration);
      if (!byScreen.has(row.screenId)) byScreen.set(row.screenId, []);
      byScreen.get(row.screenId).push({ start, end });
    }

    const cleaningBufferMs = 30 * 60000;
    for (const [, intervals] of byScreen.entries()) {
      for (let i = 1; i < intervals.length; i++) {
        expect(intervals[i].start).toBeGreaterThanOrEqual(
          intervals[i - 1].end + cleaningBufferMs
        );
      }
    }
  });

  it("prevents double booking under concurrent hold requests", async () => {
    const contestedSeat = testSeats[0];

    const [resA, resB] = await Promise.all([
      request(app)
        .post("/api/holds")
        .set("Authorization", `Bearer ${userA.token}`)
        .send({ showId: targetShowId, seatIds: [contestedSeat.id] }),
      request(app)
        .post("/api/holds")
        .set("Authorization", `Bearer ${userB.token}`)
        .send({ showId: targetShowId, seatIds: [contestedSeat.id] }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const winnerRes = resA.status === 201 ? resA : resB;
    const winnerToken = resA.status === 201 ? userA.token : userB.token;

    const cleanup = await request(app)
      .delete(`/api/holds/${winnerRes.body.hold.id}`)
      .set("Authorization", `Bearer ${winnerToken}`);
    expect(cleanup.status).toBe(200);
  }, 20000);

  it("confirms booking idempotently, includes poster metadata, and recovers seats on cancellation", async () => {
    const seat = testSeats[1];
    const holdRes = await request(app)
      .post("/api/holds")
      .set("Authorization", `Bearer ${userA.token}`)
      .send({ showId: targetShowId, seatIds: [seat.id] });
    expect(holdRes.status).toBe(201);
    const holdId = holdRes.body.hold.id;

    const idemKey = randomUUID();
    const confirm1 = await request(app)
      .post("/api/bookings/confirm")
      .set("Authorization", `Bearer ${userA.token}`)
      .set("Idempotency-Key", idemKey)
      .send({ holdId });
    expect(confirm1.status).toBe(201);
    expect(confirm1.body.reused).toBe(false);

    const confirm2 = await request(app)
      .post("/api/bookings/confirm")
      .set("Authorization", `Bearer ${userA.token}`)
      .set("Idempotency-Key", idemKey)
      .send({ holdId });
    expect(confirm2.status).toBe(200);
    expect(confirm2.body.reused).toBe(true);
    expect(confirm2.body.booking.id).toBe(confirm1.body.booking.id);

    const listRes = await request(app)
      .get("/api/bookings")
      .set("Authorization", `Bearer ${userA.token}`);
    expect(listRes.status).toBe(200);
    const booking = listRes.body.bookings.find(
      (b) => b.id === confirm1.body.booking.id
    );
    expect(booking).toBeTruthy();
    expect(booking.movieTitle).toBe("Interstellar");
    expect(booking).toHaveProperty("posterUrl");

    const cancelRes = await request(app)
      .delete(`/api/bookings/${booking.id}`)
      .set("Authorization", `Bearer ${userA.token}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe("CANCELLED");

    const seatsAfter = await request(app).get(
      `/api/shows/${targetShowId}/seats`
    );
    const recoveredSeat = seatsAfter.body.seats.find((s) => s.id === seat.id);
    expect(recoveredSeat.status).toBe("AVAILABLE");
  }, 20000);

  it("releases seats when a hold expires", async () => {
    const seat = testSeats[2];
    const holdRes = await request(app)
      .post("/api/holds")
      .set("Authorization", `Bearer ${userB.token}`)
      .send({ showId: targetShowId, seatIds: [seat.id] });
    expect(holdRes.status).toBe(201);
    const holdId = holdRes.body.hold.id;

    await pool.query(
      `UPDATE "Hold"
       SET "expiresAt" = clock_timestamp() - INTERVAL '5 seconds'
       WHERE "id" = $1`,
      [holdId]
    );

    const expiredCount = await expireHolds();
    expect(expiredCount).toBeGreaterThanOrEqual(1);

    const seatsAfter = await request(app).get(
      `/api/shows/${targetShowId}/seats`
    );
    const releasedSeat = seatsAfter.body.seats.find((s) => s.id === seat.id);
    expect(releasedSeat.status).toBe("AVAILABLE");
  }, 20000);
});
