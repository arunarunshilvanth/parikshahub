import "dotenv/config";
import express from "express";
import { Pool } from "pg";

const app = express();

const PORT = Number(process.env.GATEWAY_PORT ?? 5004);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

app.use(express.json());

// Gateway health check
app.get("/health", (_req, res) => {
  res.json({ service: "gateway", status: "UP" });
});

// Process an examination fee payment
app.post("/charge", async (req, res) => {
  const { idempotencyKey, amountPaise } = req.body ?? {};

  if (
    typeof idempotencyKey !== "string" ||
    !idempotencyKey.trim() ||
    amountPaise !== 50000
  ) {
    return res.status(400).json({ error: "Invalid charge details" });
  }

  try {
    // Prevent duplicate charges for the same payment
    const result = await pool.query(
      `INSERT INTO gateway.charges (idempotency_key, amount_paise)
       VALUES ($1, $2)
       ON CONFLICT (idempotency_key)
       DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
       RETURNING reference, idempotency_key, amount_paise, status`,
      [idempotencyKey, amountPaise]
    );

    // Simulate a slow response after recording the charge
    const delayMs = Number(process.env.GATEWAY_DELAY_MS ?? 0);

    if (delayMs > 0) {
      console.log(`Simulating gateway delay of ${delayMs}ms`);
      await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
    }

    return res.json({ charge: result.rows[0] });
  } catch (error) {
    console.error("Gateway charge failed", error);
    return res.status(500).json({ error: "Gateway unavailable" });
  }
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Gateway simulator running on port ${PORT}`);
});