import express from "express";

const app = express();

const PORT = Number(process.env.PORT ?? 5001);

app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({
    service: "applications",
    status: "UP",
  });
});

app.listen(PORT, () => {
  console.log(`Applications service running on port ${PORT}`);
});