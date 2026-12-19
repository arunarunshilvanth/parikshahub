import { Router } from "express";
import { Prisma } from "../../../packages/database/generated/client.js";
import { prisma } from "./db.js";

export const candidateRouter = Router();

candidateRouter.post("/", async (req, res) => {
  const { name, email } = req.body ?? {};

  if (typeof name !== "string" || typeof email !== "string") {
    return res.status(400).json({ error: "Name and email required" });
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (
    !cleanName || cleanName.length > 100 ||
    cleanEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
  ) {
    return res.status(400).json({ error: "Invalid name or email" });
  }

  try {
    const candidate = await prisma.candidate.create({
      data: { name: cleanName, email: cleanEmail },
    });

    return res.status(201).json({ candidate });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({ error: "Email already registered" });
    }

    console.error("Candidate creation failed", error);
    return res.status(500).json({ error: "Registration failed" });
  }
});