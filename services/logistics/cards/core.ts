import "dotenv/config";
import { Queue, Worker } from "bullmq";
import { readFileSync } from "node:fs";
import { db } from "../allocation/store.js";
import { connection } from "../allocation/worker.js";
import { exists, saveOnce, ensureBucket } from "./storage.js";
import { objectKey, render, type Card } from "./pdf.js";

export const live = "cards-v1";
export const base = (process.env.CARD_VERIFY_BASE ?? "http://127.0.0.1:5005").replace(/\/$/,"");
export async function init() {
  await db.query(readFileSync("services/logistics/cards/schema.sql","utf8"));
  await ensureBucket();
}
export async function enqueue(exam:string, queueName=live) {
  const queue = new Queue(queueName,{connection});
  try {
    const pending = await db.query(`SELECT token FROM logistics.card WHERE exam=$1
      AND issued_at IS NULL AND revoked_at IS NULL ORDER BY candidate`,[exam]);
    for (const {token} of pending.rows) {
      const prior = await queue.getJob(token);
      if (prior && await prior.isFailed()) await prior.retry();
      else await queue.add("issue",{token},{jobId:token,attempts:4,
        backoff:{type:"exponential",delay:500},removeOnComplete:true,removeOnFail:100});
    }
    return pending.rowCount;
  } finally { await queue.close(); }
}
export function worker(queueName=live, afterWrite?:()=>Promise<void>) {
  const test = queueName.startsWith("ph06-test-");
  const w = new Worker<{token:string}>(queueName,async job=>{
    const {token}=job.data;
    const {rows}=await db.query<Card>(`SELECT c.*,a.centre,a.shift,a.number,s.district
      FROM logistics.card c JOIN logistics.assignment a USING (exam,candidate)
      JOIN logistics.seat s USING (exam,centre,shift,number)
      WHERE token=$1 AND issued_at IS NULL AND revoked_at IS NULL`,[token]);
    const card=rows[0];
    if (!card) return;
    const key=objectKey(card);
    if (!(await exists(key))) await saveOnce(key,await render(card),"application/pdf");
    else console.log("Recovered existing PDF for",token.slice(0,8));
    // A crash here leaves the object intact. Retry completes the database update.
    if (afterWrite) await afterWrite();
    await db.query(`UPDATE logistics.card SET issued_at=now()
      WHERE token=$1 AND issued_at IS NULL AND revoked_at IS NULL`,[token]);
  },{connection,concurrency:test?1:3,lockDuration:test?4000:30000,
    stalledInterval:test?1000:15000,maxStalledCount:2});
  w.on("failed",(job,e)=>console.error("Failed",job?.id,e.message));
  w.on("error",e=>console.error(e.message));
  w.on("stalled",()=>console.log("Stalled job returned to queue"));
  return w;
}
export async function valid(token:string) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) return false;
  const result=await db.query("SELECT 1 FROM logistics.card WHERE token=$1 AND issued_at IS NOT NULL AND revoked_at IS NULL",[token]);
  return result.rowCount===1;
}
