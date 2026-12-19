import express from "express";
import { paymentRouter } from "./payments.js";

import { candidateRouter } from "./candidates.js";
import { applicationRouter } from "./applications.js";

const app = express();

const PORT = Number(process.env.PORT ?? 5001);

app.use(express.json());

// Candidate registration
app.use("/api/v1/candidates", candidateRouter);

// Examination application
app.use("/api/v1/applications", applicationRouter);
app.use("/api/v1/payments", paymentRouter);

// Health check
app.get("/health", (_req, res) => {
  res.status(200).json({
    service: "applications",
    status: "UP",
  });
});

app.listen(PORT, () => {
  console.log(`Applications service running on port ${PORT}`);
});