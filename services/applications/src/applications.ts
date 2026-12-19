import { Router } from "express";
import { Prisma } from "../../../packages/database/generated/client.js";
import { prisma } from "./db.js";

export const applicationRouter = Router();

const districts = ["Hyderabad", "Medchal", "Sangareddy"];

applicationRouter.post("/", async (req, res) => {
  const {
    candidateId, examId, districtPreferences,
    accessibilityRequired = false,
  } = req.body ?? {};

  if (typeof candidateId !== "string" || !candidateId.trim() ||
      examId !== "EXAM2026" ||
      typeof accessibilityRequired !== "boolean") {
    return res.status(400).json({ error: "Invalid application details" });
  }

  if (!Array.isArray(districtPreferences) ||
      districtPreferences.length !== 3 ||
      new Set(districtPreferences).size !== 3 ||
      !districtPreferences.every(d => districts.includes(d))) {
    return res.status(400).json({ error: "Select 3 distinct valid districts" });
  }

  const eligibleIds = (process.env.WAIVER_CANDIDATE_IDS ?? "").split(",");
  const feeWaived = eligibleIds.includes(candidateId);

  try {
    const application = await prisma.$transaction(async (tx) => {
      const candidate = await tx.candidate.findUnique({
        where: { id: candidateId },
      });

      if (!candidate) return null;

      return tx.application.create({
        data: {
          candidateId, examId, districtPreferences,
          accessibilityRequired, feeWaived,
          status: feeWaived ? "CONFIRMED" : "PENDING",
        },
      });
    });

    if (!application) {
      return res.status(404).json({ error: "Candidate not found" });
    }

    return res.status(201).json({ application });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002") {
      return res.status(409).json({ error: "Already applied for this exam" });
    }
    console.error("Application creation failed", error);
    return res.status(500).json({ error: "Application failed" });
  }
});