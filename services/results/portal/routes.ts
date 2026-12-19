import "dotenv/config";
import { register } from "../scans/roster.js";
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
}, json({limit:"1mb"}));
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
const demoSize=Number(process.env.PH_DEMO_SHEETS??10);
if(!Number.isInteger(demoSize)||demoSize<3||demoSize>50) throw Error("PH_DEMO_SHEETS must be 3 to 50");
async function size(exam:string){
  return (await db.query("SELECT expected FROM results.roster WHERE exam=$1",[exam])).rows[0]?.expected??demoSize;
}
portalRoutes.post("/roster",async(req,res)=>{
  res.sendStatus(await register(req.body.exam,req.body.people));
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
          expected:await size(exam),
          versions,
          counts: Object.fromEntries(sheets.map((r) => [r.state, r.n])),
        }),
  });
});
portalRoutes.post("/scan", async (req, res) => {
  const { id, exam, shift, mode } = req.body;
  const hub = mode === "replay" ? "B" : "A";
  let sent = 0;
  const total=await size(exam);
  const position=shift===1?3:shift===2?1:2;
  const roster=Array.from({length:total},(_,i)=>({candidate:i+1===position?id:"TEST-"+(i+1),shift:1+(i+1)%3}));
  const status=await register(exam,roster);
  if(status!==200) return res.status(status).json({error:"Roster conflict"});
  for (let n = 1; n <= total; n++) {
    const { meta, chunks } = sheet(exam, n);
    meta.candidate=roster[n-1]!.candidate;
    const receipt = (await (
      await call(hub, "", "POST", meta)
    ).json()) as Receipt;
    for (const i of receipt.missing) {
      await call(hub, "/" + receipt.id + "/parts/" + i, "PUT", chunks[i]!, 204);
      sent++;
      if (mode === "pause" && n === Math.floor(total/2)+1 && i === 0)
        return res.json({
          message:
            `Paused after ${sent} of ${total*2} parts. Resume to send the remaining ${total*2-sent}.`,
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
      ` missing parts. All ${total} sheets submitted.`,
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
    SELECT r.exam FROM results.roster r WHERE r.exam=$1
    AND (SELECT count(*) FROM results.sheet WHERE exam=r.exam)=r.expected
    AND (SELECT count(*) FROM results.score WHERE exam=r.exam AND version=2)=r.expected
    AND NOT EXISTS (
      SELECT 1 FROM results.sheet s LEFT JOIN results.score f
      ON f.exam=s.exam AND f.version=2 AND f.sheet_id=s.id AND f.candidate=s.candidate
      AND f.shift=s.shift AND f.image_digest=s.digest AND f.image_key=s.object_key AND f.answers=s.answers
      WHERE s.exam=r.exam AND (s.state<>'READY' OR f.sheet_id IS NULL
        OR (r.members -> s.candidate) IS DISTINCT FROM to_jsonb(s.shift)))
    ON CONFLICT DO NOTHING`,
    [req.body.exam],
  );
  res.json({
    message: result.rowCount
      ? "Practice results released"
      : "Already released or incomplete",
  });
});
