import { Router } from "express";
import { Prisma } from "../../../packages/database/generated/client.js";
import { prisma } from "./db.js";

export const paymentRouter = Router();

// PH-04A — Initiate an examination payment
paymentRouter.post("/initiate", async (req, res) => {
  const { applicationId } = req.body ?? {};

  if (typeof applicationId !== "string" || !applicationId.trim()) {
    return res.status(400).json({
      error: "Application ID is required",
    });
  }

  try {
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { payment: true },
    });

    if (!application) {
      return res.status(404).json({
        error: "Application not found",
      });
    }

    if (application.feeWaived) {
      return res.status(409).json({
        error: "Payment is not required",
      });
    }

    // Reuse the existing payment
    if (application.payment) {
      return res.status(200).json({
        payment: application.payment,
      });
    }

    // Create a new payment with a stable idempotency key
    const payment = await prisma.payment.create({
      data: {
        applicationId,
        idempotencyKey: `exam-fee:${applicationId}`,
        amountPaise: 50000,
        status: "PENDING",
      },
    });

    return res.status(201).json({ payment });
  } catch (error) {
    // Handle simultaneous payment initiation requests
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const existingPayment = await prisma.payment.findUnique({
        where: { applicationId },
      });

      if (existingPayment) {
        return res.status(200).json({
          payment: existingPayment,
        });
      }
    }

    console.error("Payment initiation failed", error);

    return res.status(500).json({
      error: "Payment initiation failed",
    });
  }
});

// PH-04C — Submit payment to the gateway
paymentRouter.post("/:id/submit", async (req, res) => {
  const payment = await prisma.payment.findUnique({
    where: { id: req.params.id },
  });

  if (!payment) {
    return res.status(404).json({
      error: "Payment not found",
    });
  }

  if (payment.status !== "PENDING") {
    return res.status(409).json({
      error: "Payment is not pending",
    });
  }

  const gatewayUrl =
    process.env.GATEWAY_URL ?? "http://127.0.0.1:5004";

  try {
    // Communicate with the payment gateway
    const response = await fetch(`${gatewayUrl}/charge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        idempotencyKey: payment.idempotencyKey,
        amountPaise: payment.amountPaise,
      }),
      signal: AbortSignal.timeout(2000),
    });

    if (!response.ok) {
      return res.status(502).json({
        error: "Gateway request failed",
      });
    }

    const result = await response.json();
    // Read the latest status after the gateway callback.
    const current = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
      select: { status: true },
    });

    return res.status(200).json({
      paymentId: payment.id,
      status: current.status,
      gateway: result,
    });
  } catch (error) {
    // Preserve pending status when the outcome is uncertain
    const timedOut =
      error instanceof Error && error.name === "TimeoutError";

    console.error("Gateway request interrupted", error);

    return res.status(202).json({
      paymentId: payment.id,
      status: "PENDING",
      reason: timedOut
        ? "GATEWAY_TIMEOUT"
        : "GATEWAY_UNAVAILABLE",
      message: "Payment confirmation pending",
    });
  }
});