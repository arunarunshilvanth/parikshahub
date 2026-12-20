import "dotenv/config";
import express from "express";
import { Pool } from "pg";
import { setTimeout as delay } from "node:timers/promises";

const app = express();

const PORT = Number(process.env.GATEWAY_PORT ?? 5004);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});
pool.on("error", (error: Error) => {
  console.error("Idle PostgreSQL connection closed", error.message);
});

const callbackUrl =
  process.env.CALLBACK_URL ??
  "http://127.0.0.1:5001/api/v1/payments/callback";

const secret = process.env.GATEWAY_CALLBACK_SECRET;

if (!secret) {
  throw new Error("GATEWAY_CALLBACK_SECRET is missing");
}

app.use(express.json());

type Charge = {
  reference: string;
  idempotency_key: string;
  amount_paise: number;
  status: string;
};

// Send payment confirmation to Applications
async function sendCallback(charge: Charge) {
  const response = await fetch(callbackUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-gateway-secret": secret!,
    },
    body: JSON.stringify({
      idempotencyKey: charge.idempotency_key,
      reference: charge.reference,
      amountPaise: charge.amount_paise,
      status: charge.status,
    }),
    signal: AbortSignal.timeout(5000),
  });

  const result = await response.text();

  if (!response.ok) {
    throw new Error(`Callback failed: ${response.status} ${result}`);
  }

  console.log("Callback response:", result);
}

// Retry delivery if acknowledgement is missing
async function deliverCallback(charge: Charge) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await sendCallback(charge);
      return;
    } catch (error) {
      console.error(`Callback attempt ${attempt} failed`, error);

      if (attempt < 3) {
        await delay(1000 * 2 ** (attempt - 1));
      }
    }
  }

  console.error("Callback delivery exhausted", charge.reference);
}

app.get("/health", (_req, res) => {
  res.json({ service: "gateway", status: "UP" });
});

app.post("/charge", async (req, res) => {
  const { idempotencyKey, amountPaise } = req.body ?? {};

  if (
    typeof idempotencyKey !== "string" ||
    !idempotencyKey.trim() ||
    amountPaise !== 50000
  ) {
    return res.status(400).json({
      error: "Invalid charge details",
    });
  }

  try {
    const result = await pool.query<Charge>(
      `INSERT INTO gateway.charges
       (idempotency_key, amount_paise)
       VALUES ($1, $2)
       ON CONFLICT (idempotency_key)
       DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
       RETURNING reference, idempotency_key, amount_paise, status`,
      [idempotencyKey, amountPaise]
    );

    const charge = result.rows[0];

    if (!charge) {
      throw new Error("Charge record missing");
    }

    const delayMs = Number(process.env.GATEWAY_DELAY_MS ?? 0);

    if (delayMs > 0) {
      console.log(`Simulating delay of ${delayMs}ms`);
      await delay(delayMs);
    }

    // Deliver confirmation independently of the original HTTP response
    await deliverCallback(charge);

    // Intentionally simulate duplicate gateway callbacks
    if (process.env.GATEWAY_DUPLICATE_CALLBACK === "true") {
      console.log("Sending duplicate callback");
      await deliverCallback(charge);
    }

    if (!res.destroyed && !res.headersSent) {
      return res.json({ charge });
    }
  } catch (error) {
    console.error("Gateway charge failed", error);

    if (!res.destroyed && !res.headersSent) {
      return res.status(500).json({
        error: "Gateway unavailable",
      });
    }
  }
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Gateway simulator running on port ${PORT}`);
});