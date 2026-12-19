import "dotenv/config";
import {createHash} from "node:crypto";
import {generate} from "./grid.js";
const url=process.env.SCAN_API??"http://127.0.0.1:5003/api/v1/scans";
const sum=(data:Buffer)=>createHash("sha256").update(data).digest("hex");
export async function call(hub:string,path:string,method:string,data?:Buffer|object,expected=200){
  const binary=Buffer.isBuffer(data);
  const headers={"x-hub":hub,"x-hub-key":process.env["SCAN_HUB_"+hub]??"",
    "Content-Type":binary?"application/octet-stream":"application/json"};
  const opts:RequestInit={method,headers,signal:AbortSignal.timeout(15000)};
  if(data) opts.body=binary?new Uint8Array(data):JSON.stringify(data);
  const r=await fetch(url+path,opts);
  if(r.status!==expected) throw Error(method+" "+path+" returned "+r.status+" expected "+expected+" "+(await r.text()).slice(0,120));
  return r;
}
export function sheet(exam:string,n:number){
  const {bytes,answers}=generate(n);
  const mid=Math.ceil(bytes.length/2);
  const chunks=[bytes.subarray(0,mid),bytes.subarray(mid)];
  const meta={exam,candidate:"TEST-"+n,shift:1+n%3,batch:"batch-01",digest:sum(bytes),parts:chunks.map(sum)};
  return {meta,chunks,answers};
}
export type Receipt={id:string;state:string;missing:number[]};
export async function batch(exam:string,hub:string,interrupt=false){
  let sent=0;
  for(let n=1;n<=10;n++) {
    const {meta,chunks}=sheet(exam,n);
    const receipt=await (await call(hub,"","POST",meta)).json() as Receipt;
    for(const i of receipt.missing) {
      await call(hub,"/"+receipt.id+"/parts/"+i,"PUT",chunks[i]!,204);
      sent++;
      if(interrupt && n===6 && i===0) {
        console.log("Hub A interrupted after 5 sheets and half of sheet 6");
        process.exit(42);
      }
    }
    await call(hub,"/"+receipt.id+"/finish","POST",undefined,202);
  }
  return sent;
}
