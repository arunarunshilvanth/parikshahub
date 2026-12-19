import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {availableParallelism} from "node:os";
const post=async(path,data)=>{
  const r=await fetch("http://127.0.0.1:5003/internal/portal/"+path,{
    method:"POST",headers:{"content-type":"application/json","x-internal":process.env.PORTAL_INTERNAL},
    body:JSON.stringify(data),signal:AbortSignal.timeout(5000)});
  if(!r.ok)throw Error("Results API "+r.status);
  return r.json();
};
export async function verify(exam){
  assert.match(exam,/^PH07-[0-9a-f-]{36}$/);
  const lookup=n=>post("status",{exam,id:"TEST-"+n,role:"candidate"});
  const hidden=await lookup(1);
  assert.equal(hidden.released,false);
  assert.deepEqual(hidden.scores,[]);
  assert.equal((await post("release",{exam})).message,"Practice results released");
  const baseline=[];
  for(let n=1;n<=10;n++){
    const result=await lookup(n);
    assert.equal(result.released,true);
    assert.deepEqual(result.scores.map(s=>s.version),[1,2]);
    assert.ok(result.scores.every(s=>s.shift===1+n%3&&Number.isFinite(Number(s.normalised))));
    baseline[n]=JSON.stringify(result.scores);
  }
  console.log("PASS hidden before release and two versions visible for all ten synthetic candidates after release");
  return async n=>{
    const result=await lookup(n);
    if(!result.released||JSON.stringify(result.scores)!==baseline[n]) throw Error("Wrong score response");
  };
}
export async function load(read,seed){
  const results=[];
  const round=n=>Number(n.toFixed(2));
  for(const concurrency of [1,5,15,30]){
    const samples=[];
    let count=0,failed=0;
    const start=performance.now();
    await Promise.all(Array.from({length:concurrency},async()=>{
      while(performance.now()-start<5000 && count<20000){
        const n=1+(count++ + seed)%10;
        const at=performance.now();
        try{await read(n);samples.push(performance.now()-at)}catch{failed++}
      }
    }));
    const seconds=(performance.now()-start)/1000;
    samples.sort((a,b)=>a-b);
    const pct=p=>samples.length?round(samples[Math.ceil(p*samples.length)-1]):null;
    const row={concurrency,seconds:round(seconds),requests:count,failed,okPerSec:round(samples.length/seconds),
      p50ms:pct(.5),p95ms:pct(.95),p99ms:pct(.99)};
    results.push(row);
    console.log("Load stage",concurrency,"complete");
  }
  console.table(results);
  mkdirSync("checks/local",{recursive:true});
  writeFileSync("checks/local/load.json",JSON.stringify({at:new Date(),seed,node:process.version,
    cores:availableParallelism(),workload:"Local Results HTTP, 10 synthetic candidates, two published revisions, success latency",results},null,2));
  assert.ok(results.every(r=>r.failed===0 && r.requests>0),"Failed result lookups. Inspect the table.");
}
