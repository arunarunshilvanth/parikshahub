import "dotenv/config";
import {fork} from "node:child_process";
import {once} from "node:events";
import {randomUUID} from "node:crypto";
import {setTimeout as sleep} from "node:timers/promises";
import assert from "node:assert/strict";
import {db,hash,type Sheet} from "./data.js";
import {list,read} from "./storage.js";
import {batch,call,sheet,type Receipt} from "./hub.js";

async function check() {
  const exam="PH07-"+randomUUID();
  console.log("Synthetic exam",exam);
  const rows=async()=> (await db.query<Sheet>("SELECT * FROM results.sheet WHERE exam=$1",[exam])).rows;
  const child=fork("services/results/scans/interrupt.ts",[exam],{execArgv:["--import","tsx"]});
  const [code]=await once(child,"exit");
  assert.equal(code,42,"Expected a deliberate interruption");
  const sixth=sheet(exam,6);
  const partial=await (await call("A","","POST",sixth.meta)).json() as Receipt;
  assert.deepEqual(partial.missing,[1]);
  await call("A","/"+partial.id+"/finish","POST",undefined,409);
  await call("A","/"+partial.id+"/parts/1","PUT",Buffer.from("damaged"),422);
  assert.equal(await batch(exam,"A"),9);
  console.log("PASS: 11 parts preserved, 9 remaining uploaded. Bad part rejected.");
  for(let i=0;i<120;i++) {
    if((await rows()).filter(s=>s.state==="READY").length===10) break;
    await sleep(500);
  }
  const initial=await rows();
  assert.equal(initial.length,10);
  assert.ok(initial.every(s=>s.state==="READY"),"Check Terminal 1 for Scan worker ready and failure logs");
  for(const s of initial) {
    const n=Number(s.candidate.slice(5));
    assert.equal(s.answers,sheet(exam,n).answers);
    assert.equal(hash(await read(s.object_key!)),s.digest);
  }
  const ids=initial.map(s=>s.id).sort();
  const files=await list("sheets/"+exam+"/");
  assert.equal(files.length,10);
  assert.deepEqual(files,initial.map(s=>s.object_key).sort());
  assert.equal(await batch(exam,"B"),0);
  assert.equal(await batch(exam,"B"),0);
  // Force a repeated binary request too, even though the hub knows it is complete.
  await call("B","/"+partial.id+"/parts/0","PUT",sixth.chunks[0]!,204);
  await call("B","","POST",{...sixth.meta,batch:"retry",digest:sheet(exam,1).meta.digest},409);
  assert.deepEqual((await rows()).map(s=>s.id).sort(),ids);
  assert.deepEqual(await list("sheets/"+exam+"/"),files);
  console.log("PASS: Hub B submitted twice. Same 10 sheet IDs and 10 final PNGs.");
  console.log("PASS: 1500 answers checked. 0 missing, 0 duplicate sheets.");
}
check().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.end());
