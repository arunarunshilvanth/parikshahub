import "dotenv/config";
import { Router, json } from "express";
import { Pool } from "pg";
import { publish } from "../allocation/publish.js";
import { randomUUID } from "node:crypto";
const db = new Pool({ connectionString: process.env.DATABASE_URL });
db.on("error", (error: Error) => {
  console.error("Idle PostgreSQL connection closed", error.message);
});
export const portalRoutes = Router();
portalRoutes.use((req, res, next) => {
  if (
    !process.env.PORTAL_INTERNAL ||
    req.get("x-internal") !== process.env.PORTAL_INTERNAL
  )
    return res.sendStatus(403);
  next();
}, json());
portalRoutes.get("/:id", async (req, res) => {
  const result = await db.query(
    `SELECT c.name,c.email,a.id AS application,a."examId" AS exam,
    a."districtPreferences" AS districts,a."accessibilityRequired" AS accessible,
    a.status,a."feeWaived" AS waived,p.id AS payment,p.status AS paid,p."amountPaise" AS amount
    FROM "Candidate" c LEFT JOIN "Application" a ON a."candidateId"=c.id
    LEFT JOIN "Payment" p ON p."applicationId"=a.id WHERE c.id=$1
    ORDER BY a."createdAt" DESC LIMIT 1`,
    [req.params.id],
  );
  if (!result.rowCount)
    return res
      .status(404)
      .json({ error: "Demo profile unavailable. Register a new profile." });
  res.json(result.rows[0]);
});
// Practice registrations get an isolated exam. Never mutate the frozen EXAM2026 roster.
portalRoutes.post("/apply", async (req, res) => {
  const { id, districts, accessible } = req.body;
  if (
    !Array.isArray(districts) ||
    districts.length !== 3 ||
    typeof accessible !== "boolean" ||
    !["Hyderabad", "Medchal", "Sangareddy"].every((d) => districts.includes(d))
  )
    return res.sendStatus(400);
  const waived = (process.env.WAIVER_CANDIDATE_IDS ?? "")
    .split(",")
    .includes(id);
  const saved = await db.query(
    `INSERT INTO "Application" (id,"candidateId","examId","districtPreferences",
    "accessibilityRequired","feeWaived",status)
    VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
    [
      randomUUID(),
      id,
      "WEB-" + id,
      districts,
      accessible,
      waived,
      waived ? "CONFIRMED" : "PENDING",
    ],
  );
  res.json({
    message: saved.rowCount ? "Application submitted" : "Already submitted",
  });
});
portalRoutes.post("/publish", async (req, res) => {
  await publish(req.body.exam);
  res.json({ message: "Seat job queued" });
});
