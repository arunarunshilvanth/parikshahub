import "dotenv/config";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";
function browser(){
  let cookie="";
  return async(path,body,expected=200)=>{
    const r=await fetch("http://127.0.0.1:5173/api/"+path,{
      method:body?"POST":"GET",headers:{"x-portal":"1","content-type":"application/json",cookie},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(45000)});
    assert.equal(r.status,expected,path+" "+(body?.action??"")+" HTTP "+r.status);
    cookie=r.headers.get("set-cookie")?.split(";")[0]??cookie;
    if(expected!==200)return;
    if(path==="ticket")return Buffer.from(await r.arrayBuffer()).subarray(0,5).toString();
    return r.json();
  };
}
async function until(api,label,ok){
  for(let i=0;i<90;i++){
    const s=await api("state");
    if(ok(s))return s;
    await wait(500);
  }
  throw Error("Timed out waiting for "+label);
}
const candidate=browser(),staff=browser(),scan=browser(),peer=browser();
const suffix=randomUUID().slice(0,6).replace(/[0-9]/g,d=>String.fromCharCode(97+Number(d)));
const name="Demo "+suffix;
const {key}=await candidate("register",{name,email:randomUUID()+"@example.invalid"});
const {id}=await candidate("state");
await candidate("action",{action:"apply",districts:["Hyderabad","Medchal","Sangareddy"],accessible:false});
await candidate("action",{action:"pay"});
const paid=await until(candidate,"confirmation",s=>s.person.status==="CONFIRMED"&&s.person.paid==="SUCCESS");
assert.equal(paid.person.amount,50000);
console.log("PASS",name,"registration, application and fee confirmation");
for(const [session,role] of [[staff,"admin"],[scan,"scanner"]]){
  await session("login",{role,key:process.env["PORTAL_"+role.toUpperCase()]});
  await session("select",{id});
}
await staff("action",{action:"allocate"});
await until(staff,"allocation",s=>s.seat.centre);
await staff("action",{action:"card"});
const allocated=await until(candidate,"card",s=>s.seat.ready);
assert.equal(await candidate("ticket"),"%PDF-");
await staff("ticket",undefined,403);
await candidate("action",{action:"release"},403);
await scan("action",{action:"pause"});
await staff("action",{action:"v1"},403);
await scan("action",{action:"resume"});
const ready=await until(staff,"all scans",s=>s.result.counts.READY===s.result.expected);
await scan("action",{action:"replay"});
console.log("PASS assigned seat, PDF, interrupted upload, replay,",ready.result.expected,"ready");
for(const version of [1,2]){
  await staff("action",{action:"v"+version});
  await until(staff,"revision "+version,s=>s.result.versions.some(v=>v.version===version&&v.n===ready.result.expected));
}
assert.deepEqual((await candidate("state")).result.scores,[]);
await staff("action",{action:"release"});
await candidate("logout",{});
await candidate("login",{key,role:"candidate"});
const current=await candidate("state");
assert.equal(current.id,id);
const [a,b]=current.result.scores;
assert.equal(a.version,1);assert.equal(b.version,2);
assert.equal(b.shift,allocated.seat.shift);
assert.ok(b.changes.length);
assert.equal(Number(b.raw)-Number(a.raw),b.changes.reduce((sum,c)=>sum+c.delta,0));
await peer("register",{name:"Peer "+suffix,email:randomUUID()+"@example.invalid"});
await peer("select",{id},403);
await peer("ticket?id="+id,undefined,400);
const other=await peer("state?id="+id);
assert.notEqual(other.id,id);
assert.deepEqual(other.result.scores,[]);
assert.equal(other.person.name,"Peer "+suffix);
console.log("PASS same candidate saw both revisions after release. Second account denied access.");
for(const session of [staff,candidate,scan,peer])await session("logout",{});
