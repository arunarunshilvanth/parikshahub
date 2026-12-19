import "dotenv/config";
import {spawn} from "node:child_process";
import {randomTests} from "./random.mjs";
import {payment} from "./payment.mjs";
import {verify,load} from "./load.mjs";
const mode=process.argv[2]??"all", seed=Number(process.argv[3]??2026);
if(!["all","random","1","2","4","7","10","11","journey","load"].includes(mode)||!Number.isInteger(seed)||seed<0||seed>4294967295)
  throw Error("Usage: npm run scenario -- <all|1|2|4|7|10|11|journey|random|load> [uint32 seed]");
function check(file,...args){
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,["--import","tsx","services/"+file+"/check.ts",...args],
      {stdio:["ignore","pipe","inherit"],timeout:180000});
    let log="";
    child.stdout.setEncoding("utf8").on("data",s=>{log+=s;process.stdout.write(s)});
    child.once("error",reject);
    child.once("close",code=>code===0?resolve(log):reject(Error(file+" failed or timed out")));
  });
}
async function run(){
  console.log("PH-10",mode,"seed",seed);
  if(mode==="11"||mode==="all")await import("./cohort.mjs");
  if(mode==="journey"||mode==="all")await import("./journey.mjs");
  if(["all","random","2"].includes(mode))randomTests(seed);
  if(["all","1"].includes(mode))await payment();
  if(["all","2"].includes(mode))await check("logistics/allocation");
  if(["all","4"].includes(mode))await check("logistics/cards");
  if(["all","7","10","load"].includes(mode)){
    const out=await check("results/scans");
    const exam=out.match(/Synthetic exam (PH07-[\da-f-]{36})/)?.[1];
    if(!exam)throw Error("Missing synthetic exam ID");
    if(mode!=="7"){
      await check("results/scoring",exam);
      const read=await verify(exam);
      if(mode==="all"||mode==="load")await load(read,seed);
    }
  }
  console.log("PASS PH-10",mode);
}
run().catch(e=>{console.error("FAIL PH-10",e.message);process.exitCode=1});
