const { randomUUID } = require("crypto");
const { pool } = require("../config/db");

function serviceError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function transaction(callback) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await callback(client);

    await client.query("COMMIT");

    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function releaseExpiredHolds(client) {
  const result = await client.query(
    `UPDATE "Hold"
     SET "status" = 'EXPIRED'
     WHERE "status" = 'ACTIVE'
       AND "expiresAt" <= clock_timestamp()
     RETURNING "id"`
  );

  const holdIds = result.rows.map(row => row.id);

  if (holdIds.length > 0) {
    await client.query(
      `UPDATE "ShowSeat"
       SET "status" = 'AVAILABLE',
           "holdId" = NULL
       WHERE "holdId" = ANY($1::text[])
         AND "status" = 'HELD'`,
      [holdIds]
    );
  }

  return holdIds.length;
}

async function expireHolds() {
  return transaction(releaseExpiredHolds);
}

async function createHold(userId, showId, seatIds) {
  await expireHolds();

  return transaction(async client => {
    const show = await client.query(
      `SELECT "id"
       FROM "Show"
       WHERE "id" = $1
         AND "startTime" > clock_timestamp()`,
      [showId]
    );

    if (!show.rows.length) {
      throw serviceError(
        404,
        "Show not found or already started"
      );
    }

    const seats = await client.query(
      `SELECT "id", "price", "status"
       FROM "ShowSeat"
       WHERE "showId" = $1
         AND "id" = ANY($2::text[])
       ORDER BY "id"
       FOR UPDATE`,
      [showId, seatIds]
    );

    if (seats.rows.length !== seatIds.length) {
      throw serviceError(400, "Invalid seats selected");
    }

    if (
      seats.rows.some(
        seat => seat.status !== "AVAILABLE"
      )
    ) {
      throw serviceError(
        409,
        "One or more seats are no longer available"
      );
    }

    const holdId = randomUUID();

    const totalAmount = seats.rows.reduce(
      (total, seat) => total + seat.price,
      0
    );

    const hold = await client.query(
      `INSERT INTO "Hold"
       (
         "id", "userId", "showId",
         "status", "expiresAt", "createdAt"
       )
       VALUES (
         $1, $2, $3, 'ACTIVE',
         clock_timestamp() + INTERVAL '120 seconds',
         clock_timestamp()
       )
       RETURNING *`,
      [holdId, userId, showId]
    );

    const updated = await client.query(
      `UPDATE "ShowSeat"
       SET "status" = 'HELD',
           "holdId" = $1
       WHERE "showId" = $2
         AND "id" = ANY($3::text[])
         AND "status" = 'AVAILABLE'`,
      [holdId, showId, seatIds]
    );

    if (updated.rowCount !== seatIds.length) {
      throw serviceError(
        409,
        "Unable to reserve all selected seats"
      );
    }

    return {
      ...hold.rows[0],
      seatIds,
      totalAmount,
      expiresIn: 120,
    };
  });
}

async function getHold(userId, holdId) {
  await expireHolds();

  const result = await pool.query(
    `SELECT *
     FROM "Hold"
     WHERE "id" = $1
       AND "userId" = $2`,
    [holdId, userId]
  );

  if (!result.rows.length) {
    throw serviceError(404, "Hold not found");
  }

  return result.rows[0];
}

async function cancelHold(userId, holdId) {
  await expireHolds();

  return transaction(async client => {
    const result = await client.query(
      `UPDATE "Hold"
       SET "status" = 'CANCELLED'
       WHERE "id" = $1
         AND "userId" = $2
         AND "status" = 'ACTIVE'
         AND "expiresAt" > clock_timestamp()
       RETURNING *`,
      [holdId, userId]
    );

    if (!result.rows.length) {
      throw serviceError(
        409,
        "No active reservation found"
      );
    }

    await client.query(
      `UPDATE "ShowSeat"
       SET "status" = 'AVAILABLE',
           "holdId" = NULL
       WHERE "holdId" = $1
         AND "status" = 'HELD'`,
      [holdId]
    );

    return result.rows[0];
  });
}

module.exports = {
  createHold,
  getHold,
  cancelHold,
  expireHolds,
};