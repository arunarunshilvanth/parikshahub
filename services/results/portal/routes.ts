import "dotenv/config";
import { Router, json } from "express";
import { Queue } from "bullmq";
import { db, connection } from "../scans/data.js";
import { topic } from "../scoring/store.js";
import { call, sheet, type Receipt } from "../scans/hub.js";
export const portalRoutes = Router();
portalRoutes.use((req, res, next) => {
  if (
    !process.env.PORTAL_INTERNAL ||
    req.get("x-internal") !== process.env.PORTAL_INTERNAL
  )
    return res.sendStatus(403);
  next();
}, json());
let init: Promise<unknown> | undefined;
portalRoutes.use(async (_req, _res, next) => {
  init ??= db.query(
    "CREATE TABLE IF NOT EXISTS results.portal_release(exam text PRIMARY KEY,released_at timestamptz DEFAULT now())",
  );
  try {
    await init;
    next();
  } catch (e) {
    init = undefined;
    next(e);
  }
});
portalRoutes.post("/status", async (req, res) => {
  const { exam, id, role } = req.body;
  const sheets = (
    await db.query(
      "SELECT state,count(*)::int AS n FROM results.sheet WHERE exam=$1 GROUP BY state",
      [exam],
    )
  ).rows;
  const released = !!(
    await db.query("SELECT 1 FROM results.portal_release WHERE exam=$1", [exam])
  ).rowCount;
  const versions = (
    await db.query(
      "SELECT version,count(*)::int AS n FROM results.score WHERE exam=$1 GROUP BY version ORDER BY version",
      [exam],
    )
  ).rows;
  const scores =
    released && role === "candidate"
      ? (
          await db.query(
            `SELECT version,raw,normalised,wrong,changes,shift FROM results.score
    WHERE exam=$1 AND candidate=$2 ORDER BY version`,
            [exam, id],
          )
        ).rows
      : [];
  res.json({
    released,
    scores,
    ...(role === "candidate"
      ? {}
      : {
          versions,
          counts: Object.fromEntries(sheets.map((r) => [r.state, r.n])),
        }),
  });
});
portalRoutes.post("/scan", async (req, res) => {
  const { id, exam, shift, mode } = req.body;
  const hub = mode === "replay" ? "B" : "A";
  let sent = 0;
  for (let n = 1; n <= 10; n++) {
    const { meta, chunks } = sheet(exam, n);
    if (n === (shift === 1 ? 3 : shift === 2 ? 1 : 2)) meta.candidate = id;
    const receipt = (await (
      await call(hub, "", "POST", meta)
    ).json()) as Receipt;
    for (const i of receipt.missing) {
      await call(hub, "/" + receipt.id + "/parts/" + i, "PUT", chunks[i]!, 204);
      sent++;
      if (mode === "pause" && n === 6 && i === 0)
        return res.json({
          message:
            "Paused after 11 of 20 parts. Resume to send the remaining 9.",
        });
    }
    await call(hub, "/" + receipt.id + "/finish", "POST", undefined, 202);
  }
  res.json({
    message:
      "Hub " +
      hub +
      " sent " +
      sent +
      " missing parts. All ten sheets submitted.",
  });
});
portalRoutes.post("/grade", async (req, res) => {
  const { exam, version } = req.body;
  if (![1, 2].includes(version)) return res.sendStatus(400);
  const q = new Queue(topic, { connection });
  try {
    const job = await q.add(
      "score-key-revision",
      { exam, version },
      {
        attempts: 3,
        backoff: { type: "exponential", delay: 500 },
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    );
    res.json({ message: "Scoring job " + job.id + " queued" });
  } finally {
    await q.close();
  }
});
portalRoutes.post("/release", async (req, res) => {
  const result = await db.query(
    `INSERT INTO results.portal_release(exam)
    SELECT $1::text WHERE (SELECT count(*) FROM results.score WHERE exam=$1 AND version=2)=10
    AND (SELECT count(*) FROM results.sheet WHERE exam=$1)=10
    AND NOT EXISTS (SELECT 1 FROM results.sheet WHERE exam=$1 AND state<>'READY')
    ON CONFLICT DO NOTHING`,
    [req.body.exam],
  );
  res.json({
    message: result.rowCount
      ? "Practice results released"
      : "Already released or incomplete",
  });
});
