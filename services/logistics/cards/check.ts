import "dotenv/config";
import { fork } from "node:child_process";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { once } from "node:events";
import { PDFDocument } from "pdf-lib";
import { db, seed, allocate } from "../allocation/store.js";
import { districts } from "../allocation/plan.js";
import { init, base, worker, enqueue, valid } from "./core.js";
import { list, read } from "./storage.js";
import { objectKey } from "./pdf.js";

async function check() {
  await init();
  const exam="ph06-test-"+randomUUID();
  await seed(exam);
  const applicants=Array.from({length:10},(_,i)=>({
    application:"a"+i,candidate:"p"+i,time:new Date(i).toISOString(),
    districts,ground:false,scribe:false
  }));
  await allocate({exam,applicants});
  await db.query(`INSERT INTO logistics.card(exam,candidate,name,verification_base)
    SELECT exam,candidate,'Test candidate '||candidate,$2 FROM logistics.assignment WHERE exam=$1`,[exam,base]);
  const prefix="tickets/"+exam+"/";
  const ready=async()=> (await db.query("SELECT * FROM logistics.card WHERE exam=$1 AND issued_at IS NOT NULL",[exam])).rows;
  await enqueue(exam,exam);
  const child=fork("services/logistics/cards/child.ts",[exam],{execArgv:["--import","tsx"]});
  const exited=once(child,"exit");
  try {
    const [message]=await once(child,"message",{signal:AbortSignal.timeout(35000)});
    assert.equal(message,"after-upload");
  } finally { child.kill("SIGKILL"); await exited; }
  const before=await ready();
  const files=await list(prefix);
  console.log("Worker killed. PDFs:",files.length,"Database ready:",before.length);
  assert.equal(files.length,5); assert.equal(before.length,4);
  const replacement=worker(exam);
  try {
    for (let i=0;i<120 && (await ready()).length<10;i++) await wait(500);
    const cards=await ready();
    assert.equal(cards.length,10);
    assert.deepEqual(await list(prefix),cards.map(c=>objectKey(c)).sort());
    assert.equal(new Set(cards.map(c=>c.candidate)).size,10);
    for (const c of cards) {
      assert.equal((await PDFDocument.load(await read(objectKey(c)))).getPageCount(),1);
      assert.ok(await valid(c.token));
    }
    assert.equal(await enqueue(exam,exam),0);
    await db.query("UPDATE logistics.card SET revoked_at=now() WHERE token=$1",[cards[0].token]);
    assert.equal(await valid(cards[0].token),false);
    console.log("PASS: 10 candidates, 10 readable PDFs, 0 missing, 0 duplicates");
    console.log("PASS: rerun queued 0. Withdrawn test card is INVALID.");
  } finally { await replacement.close(); }
}
check().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>db.end());
