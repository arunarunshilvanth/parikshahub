import "dotenv/config";
import assert from "node:assert/strict";
import {Queue,QueueEvents} from "bullmq";
import {connection,db} from "../scans/data.js";
import {load,units} from "./marks.js";
import {selectExam,topic} from "./store.js";

function stats(values:number[]){
  const mean=values.reduce((s,x)=>s+x,0)/values.length;
  const sd=Math.sqrt(values.reduce((s,x)=>s+(x-mean)**2,0)/values.length);
  return {mean,sd};
}
async function check(){
  const exam=await selectExam(process.argv[2]);
  console.log("Scoring",exam);
  assert.deepEqual([units("A","A"),units("B","A"),units("_","A"),units("_","DROP"),units("D","AD")],[4,-1,0,4,4]);
  const v1=load(1),v2=load(2);
  const edits=[1,2,3].flatMap(n=>v2.keys[n]!.filter((key,i)=>key!==v1.keys[n]![i]));
  assert.equal(edits.length,4);
  assert.equal(edits.filter(k=>k==="DROP").length,1);
  const q=new Queue(topic,{connection});
  const events=new QueueEvents(topic,{connection});
  try {
    await events.waitUntilReady();
    async function submit(version:number) {
      const job=await q.add("score-key-revision",{exam,version},{
        attempts:3,backoff:{type:"exponential",delay:500},removeOnComplete:50,removeOnFail:50});
      return job.waitUntilFinished(events,30000);
    }
    const scores=async(version:number)=>(await db.query(`SELECT * FROM results.score
      WHERE exam=$1 AND version=$2 ORDER BY sheet_id`,[exam,version])).rows;
    console.log("Provisional",await submit(1));
    const first=await scores(1);
    assert.equal(first.length,10);
    const outcomes=await Promise.all([submit(2),submit(2)]);
    assert.ok(outcomes.includes("REUSED"));
    assert.ok(outcomes.filter(s=>s==="CREATED").length<=1);
    console.log("Concurrent revised jobs",outcomes);
    const second=await scores(2);
    assert.equal(second.length,10);
    assert.equal(await submit(2),"REUSED");
    assert.deepEqual(await scores(1),first);
    assert.deepEqual(await scores(2),second);
    assert.equal(new Set(second.map(s=>s.sheet_id)).size,10);
    console.log("PASS: 10 sheets per version. No duplicate scores. Original scores preserved.");
    for (const group of [first,second]){
      const all=stats(group.map(s=>Number(s.raw)));
      for(const s of group) {
        const paper=(s.version===1?v1:v2).keys[s.shift]!;
        let raw=0;
        for(let i=0;i<150;i++){
          const k=paper[i]!,a=s.answers[i];
          raw+=k==="DROP"?1:a==="_"?0:k.includes(a)?1:-0.25;
        }
        assert.equal(Number(s.raw),raw);
        const local=stats(group.filter(x=>x.shift===s.shift).map(x=>Number(x.raw)));
        const adjusted=local.sd===0?all.mean:(raw-local.mean)/local.sd*all.sd+all.mean;
        assert.ok(Math.abs(Number(s.normalised)-adjusted)<=0.005000001);
      }
    }
    for(const [i,s] of second.entries()){
      const old=first[i];
      assert.equal(old.sheet_id,s.sheet_id);
      assert.equal(old.image_digest,s.image_digest);
      assert.equal(Number(s.raw)-Number(old.raw),s.changes.reduce((a:number,c:{delta:number})=>a+c.delta,0));
    }
    const example=second.find(s=>s.candidate==="TEST-1");
    assert.equal(example.changes.find((x:{question:number})=>x.question===13).delta,1);
    assert.equal(example.changes.find((x:{question:number})=>x.question===1).delta,1.25);
    console.log("PASS: 3 corrected answers, 1 dropped question, 3 shifts renormalised.");
    console.log("PASS: All 20 raw and normalised scores checked. Audit deltas reconcile.");
  } finally {await events.close();await q.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.end());
