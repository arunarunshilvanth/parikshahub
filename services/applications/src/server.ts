import { portalRoutes } from "../portal/routes.js";
import express from "express";

import { candidateRouter } from "./candidates.js";
import { applicationRouter } from "./applications.js";
import { paymentRouter } from "./payments.js";
import { callbackRouter } from "./callback.js";

const app = express();

const PORT = Number(process.env.PORT ?? 5001);

app.use(express.json());

// Candidate registration
app.use("/api/v1/candidates", candidateRouter);

// Examination applications
app.use("/api/v1/applications", applicationRouter);

// Payment initiation and submission
app.use("/api/v1/payments", paymentRouter);

// Payment gateway callbacks
app.use("/api/v1/payments", callbackRouter);

// Health check
app.get("/health", (_req, res) => {
  res.status(200).json({
    service: "applications",
    status: "UP",
  });
});

app.use("/internal/portal", portalRoutes);

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Applications service running on port ${PORT}`);
});