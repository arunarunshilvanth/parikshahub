import "dotenv/config";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {fork} from "node:child_process";
import {setTimeout as wait} from "node:timers/promises";
import {Worker,Queue,QueueEvents} from "bullmq";
import assert from "node:assert/strict";
import {db,connection} from "../services/results/scans/data.ts";
import {declareRoster,sheet,call} from "../services/results/scans/hub.ts";
import {run} from "../services/results/scoring/store.ts";

async function release(exam){
  const response=await fetch("http://127.0.0.1:5003/internal/portal/release",{
    method:"POST",headers:{"Content-Type":"application/json","x-internal":process.env.PORTAL_INTERNAL},
    body:JSON.stringify({exam}),signal:AbortSignal.timeout(8000)});
  assert.ok(response.ok);
  return (await response.json()).message;
}
async function totals(exam){
  return (await db.query(`SELECT version,count(*)::int AS n FROM results.score
    WHERE exam=$1 GROUP BY version ORDER BY version`,[exam])).rows;
}
async function crash(exam,n){
  const name="ph12-"+randomUUID();
  const q=new Queue(name,{connection}), events=new QueueEvents(name,{connection});
  const stage=n===9?"halfway":"before-commit";
  const child=fork("checks/score-child.mjs",[name,stage],{execArgv:["--import","tsx"]});
  const exit=once(child,"exit");
  let recovery;
  try{
    await events.waitUntilReady();
    const job=await q.add("revised",{exam,version:2},{removeOnComplete:true});
    const [signal]=await once(child,"message",{signal:AbortSignal.timeout(35000)});
    assert.equal(signal,stage);
    child.kill("SIGKILL");await exit;
    assert.deepEqual(await totals(exam),[{version:1,n}]);
    assert.equal((await db.query("SELECT 1 FROM results.score_revision WHERE exam=$1 AND version=2",[exam])).rowCount,0);
    assert.equal(await release(exam),"Already released or incomplete");
    const done=job.waitUntilFinished(events,45000);
    recovery=new Worker(name,j=>run(j.data,String(j.id)),{connection,lockDuration:5000,stalledInterval:1000});
    assert.equal(await done,"CREATED");
    console.log("PASS killed scoring worker",stage,"- zero partial V2 scores, stalled job recovered");
  }finally{
    if(!child.killed)child.kill("SIGKILL");
    await recovery?.close();await events.close();await q.close();
  }
}
async function check(n){
  const exam="BATCH-"+randomUUID();
  const group=Array.from({length:n},(_,i)=>sheet(exam,i+1));
  const roster=group.map(({meta:{candidate,shift}})=>({candidate,shift}));
  await declareRoster(exam,roster);
  await declareRoster(exam,[...roster].reverse());
  await declareRoster(exam,roster.slice(1),409);
  await call("A","","POST",{...group[0].meta,candidate:"STRANGER"},409);
  const score=version=>run({exam,version},"size-check");
  for(let i=0;i<n;i++){
    if(i===n-1){
      await assert.rejects(score(1),/Incomplete roster/);
      assert.equal(await release(exam),"Already released or incomplete");
    }
    const {meta,chunks}=group[i];
    const {id}=await (await call("A","","POST",meta)).json();
    for(let j=0;j<chunks.length;j++)await call("A","/"+id+"/parts/"+j,"PUT",chunks[j],204);
    await call("A","/"+id+"/finish","POST",undefined,202);
  }
  for(let i=0;i<120;i++){
    const r=await db.query("SELECT 1 FROM results.sheet WHERE exam=$1 AND state='READY'",[exam]);
    if(r.rowCount===n)break;
    await wait(500);
  }
  assert.equal(await score(1),"CREATED");
  assert.equal(await release(exam),"Already released or incomplete");
  if(n===9||n===13)await crash(exam,n);
  else assert.equal(await score(2),"CREATED");
  assert.equal(await score(2),"REUSED");
  assert.deepEqual(await totals(exam),[{version:1,n},{version:2,n}]);
  assert.equal(await release(exam),"Practice results released");
  assert.equal(await release(exam),"Already released or incomplete");
  console.log("PASS",n,"sheets, roster enforced, incomplete release blocked, two complete revisions");
}
try{for(const n of [7,9,13])await check(n)}finally{await db.end()}
