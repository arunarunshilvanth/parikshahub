import {onShutdown} from "../../../demo/shutdown.js";
import "dotenv/config";
import {Queue,Worker} from "bullmq";
import {connection,db,find,hash,partKey,finalKey,schema,topic} from "./data.js";
import {read,saveOnce,ensureBucket} from "./storage.js";
import {decode} from "./grid.js";

async function processSheet(id:string) {
  const s=await find(id);
  if(!s || s.state!=="QUEUED") return;
  const chunks=[];
  for(let i=0;i<s.parts.length;i++) chunks.push(await read(partKey(s,i)));
  const image=Buffer.concat(chunks);
  const key=finalKey(s);
  let answers:string;
  try {
    if(hash(image)!==s.digest) throw Error("Whole file checksum mismatch");
    answers=decode(image);
  } catch(e) {
    await db.query("UPDATE results.sheet SET state='REVIEW',reason=$2 WHERE id=$1 AND state='QUEUED'",
      [id,(e as Error).message]);
    console.warn("Manual review required",id);
    return;
  }
  await saveOnce(key,image,"image/png");
  if(hash(await read(key))!==s.digest) throw Error("Stored image checksum mismatch");
  await db.query(`UPDATE results.sheet SET state='READY',answers=$2,object_key=$3,completed_at=now()
    WHERE id=$1 AND state='QUEUED'`,[id,answers,key]);
}
async function main(){
  await schema();
  await ensureBucket();
  const queue=new Queue(topic,{connection});
  const worker=new Worker<{id:string}>(topic,job=>processSheet(job.data.id),
    {connection,concurrency:3});
  worker.on("error",e=>console.error(e.message));
  queue.on("error",e=>console.error(e.message));
  worker.on("failed",(job,e)=>console.error("Scan failed",job?.id,e.message));
  let busy=false;
  async function publish(){
    if(busy) return;
    busy=true;
    try {
      const {rows}=await db.query("SELECT id FROM results.sheet WHERE state='QUEUED' ORDER BY received_at LIMIT 100");
      for(const {id} of rows) {
        const prior=await queue.getJob(id);
        if(prior && await prior.isFailed()) {
          await db.query("UPDATE results.sheet SET state='REVIEW',reason='Worker retries exhausted' WHERE id=$1 AND state='QUEUED'",[id]);
        } else if(!prior) await queue.add("read-sheet",{id},{jobId:id,attempts:4,
          backoff:{type:"exponential",delay:500},removeOnComplete:true,removeOnFail:500});
      }
    } catch(e) { console.error("Scan dispatch deferred",(e as Error).message); }
    finally { busy=false; }
  }
  const timer=setInterval(publish,750);
  console.log("Scan worker ready");
  async function close(){ clearInterval(timer); await worker.close(); await queue.close();  }
  onShutdown(db,close);
}
main().catch(e=>{console.error(e);process.exit(1);});
