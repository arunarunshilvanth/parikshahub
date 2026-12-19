import {Worker} from "bullmq";
import {connection} from "../services/results/scans/data.ts";
import {run} from "../services/results/scoring/store.ts";
const queue=process.argv[2];
if(!/^ph12-[0-9a-f-]{36}$/.test(queue)||!process.send) throw Error("Private test queue required");
const worker=new Worker(queue,job=>run(job.data,String(job.id),async stage=>{
  if(stage!==process.argv[3])return;
  process.send(stage);
  await new Promise(()=>{});
}),{connection,lockDuration:5000,stalledInterval:1000});
worker.on("failed",(_,err)=>{console.error(err.message);process.exit(1)});
