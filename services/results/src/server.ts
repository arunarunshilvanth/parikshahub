import { portalRoutes } from "../portal/routes.js";
import { scans } from "../scans/routes.js";
import express from "express";

const app = express();

const PORT = Number(process.env.PORT ?? 5003);

app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({
    service: "results",
    status: "UP",
  });
});

app.use("/api/v1/scans", scans);

app.use("/internal/portal", portalRoutes);

import { schema as prepareResults } from "../scans/data.js";
await prepareResults();
app.listen(PORT, "127.0.0.1", () => {
  console.log(`Results service running on port ${PORT}`);
});