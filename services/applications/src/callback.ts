import { Router } from "express";
import { prisma } from "./db.js";

export const callbackRouter = Router();

callbackRouter.post("/callback", async (req, res) => {
  const secret = process.env.GATEWAY_CALLBACK_SECRET;

  if (!secret || req.get("x-gateway-secret") !== secret) {
    return res.status(401).json({ error: "Unauthorized callback" });
  }

  const { idempotencyKey, reference, amountPaise, status } =
    req.body ?? {};

  if (
    typeof idempotencyKey !== "string" || !idempotencyKey ||
    typeof reference !== "string" || !reference.trim() ||
    amountPaise !== 50000 || status !== "SUCCESS"
  ) {
    return res.status(400).json({ error: "Invalid callback" });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { idempotencyKey },
      });

      if (!payment) return "NOT_FOUND";
      if (payment.amountPaise !== amountPaise) return "CONFLICT";

      const updated = await tx.payment.updateMany({
        where: { id: payment.id, status: "PENDING" },
        data: { status: "SUCCESS", gatewayReference: reference },
      });

      if (updated.count === 0) {
        const existing = await tx.payment.findUniqueOrThrow({
          where: { id: payment.id },
        });
        return existing.status === "SUCCESS" &&
          existing.gatewayReference === reference
          ? "DUPLICATE" : "CONFLICT";
      }

      await tx.application.update({
        where: { id: payment.applicationId },
        data: { status: "CONFIRMED" },
      });

      return "PROCESSED";
    });

    if (result === "NOT_FOUND") return res.sendStatus(404);
    if (result === "CONFLICT") return res.sendStatus(409);

    return res.status(200).json({ result });
  } catch (error) {
    console.error("Callback failed", error);
    return res.status(500).json({ error: "Callback failed" });
  }
});