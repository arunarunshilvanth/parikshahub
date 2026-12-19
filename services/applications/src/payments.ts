import { Router } from "express";
import { Prisma } from "../../../packages/database/generated/client.js";
import { prisma } from "./db.js";

export const paymentRouter = Router();

paymentRouter.post("/initiate", async (req, res) => {
  const { applicationId } = req.body ?? {};

  if (typeof applicationId !== "string" || !applicationId.trim()) {
    return res.status(400).json({ error: "Application ID required" });
  }

  try {
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { payment: true },
    });

    if (!application) {
      return res.status(404).json({ error: "Application not found" });
    }

    if (application.feeWaived) {
      return res.status(409).json({ error: "Payment is waived" });
    }

    if (application.payment) {
      return res.status(200).json({ payment: application.payment });
    }

    const idempotencyKey = `exam-fee:${applicationId}`;

    const payment = await prisma.payment.create({
      data: {
        applicationId,
        idempotencyKey,
        amountPaise: 50000,
        status: "PENDING",
      },
    });

    return res.status(201).json({ payment });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002") {
      const payment = await prisma.payment.findUnique({
        where: { applicationId },
      });

      if (payment) {
        return res.status(200).json({ payment });
      }
    }

    console.error("Payment initiation failed", error);
    return res.status(500).json({ error: "Payment initiation failed" });
  }
});