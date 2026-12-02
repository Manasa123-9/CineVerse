const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on("error", (error) => {
  console.error("Database pool error:", error.message);
});

async function connectDatabase() {
  const client = await pool.connect();

  try {
    await client.query("SELECT 1");
    console.log("CineVerse database connected successfully");
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  connectDatabase,
};