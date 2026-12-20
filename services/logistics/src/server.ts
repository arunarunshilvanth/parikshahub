import { portalRoutes } from "../portal/routes.js";
import express from "express";

const app = express();

const PORT = Number(process.env.PORT ?? 5002);

app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({
    service: "logistics",
    status: "UP",
  });
});

app.use("/internal/portal", portalRoutes);

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Logistics service running on port ${PORT}`);
});