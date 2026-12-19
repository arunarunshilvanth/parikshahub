import "dotenv/config";
import {Worker} from "bullmq";
import {db,connection} from "../scans/data.js";
import {run,setup,topic,type Task} from "./store.js";
async function main(){
  await setup();
  const worker=new Worker<Task>(topic,job=>run(job.data,String(job.id)),{connection,concurrency:2});
  worker.on("ready",()=>console.log("Scoring worker ready"));
  worker.on("completed",(job,status)=>console.log(job.id,job.data.exam,"key",job.data.version,status));
  worker.on("error",e=>console.error(e.message));
  worker.on("failed",(job,e)=>console.error(job?.id,e.message));
  async function stop(){await worker.close();await db.end();}
  process.once("SIGINT",stop);
  process.once("SIGTERM",stop);
}
main().catch(e=>{console.error(e);process.exit(1);});
