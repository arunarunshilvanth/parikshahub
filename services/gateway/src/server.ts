import "dotenv/config";
import express from "express";
import { Pool } from "pg";

const app = express();
const PORT = Number(process.env.GATEWAY_PORT ?? 5004);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ service: "gateway", status: "UP" });
});

app.post("/charge", async (req, res) => {
  const { idempotencyKey, amountPaise } = req.body ?? {};

  if (typeof idempotencyKey !== "string" ||
      !idempotencyKey.trim() || amountPaise !== 50000) {
    return res.status(400).json({ error: "Invalid charge details" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO gateway.charges (idempotency_key, amount_paise)
       VALUES ($1, $2)
       ON CONFLICT (idempotency_key)
       DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
       RETURNING reference, idempotency_key, amount_paise, status`,
      [idempotencyKey, amountPaise]
    );

    return res.json({ charge: result.rows[0] });
  } catch (error) {
    console.error("Gateway charge failed", error);
    return res.status(500).json({ error: "Gateway unavailable" });
  }
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Gateway simulator running on port ${PORT}`);
});