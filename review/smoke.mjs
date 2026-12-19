import "dotenv/config";
import assert from "node:assert/strict";
const request=async(path,options={})=>{
  const r=await fetch("http://127.0.0.1:5173"+path,{...options,signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error(path+" returned "+r.status);
  return r;
};
const home=await request("/");
assert.match(await home.text(),/id="root"/);
const headers={"content-type":"application/json","x-portal":"1"};
const login=await request("/api/login",{method:"POST",headers,
  body:JSON.stringify({role:"candidate",key:process.env.PORTAL_CANDIDATE})});
headers.cookie=login.headers.get("set-cookie").split(";")[0];
try{
  const state=await (await request("/api/state",{headers})).json();
  assert.equal(state.id,process.env.PORTAL_DEMO_ID);
  assert.equal(state.person.status,"CONFIRMED");
  assert.equal(state.seat.ready,true,"Ticket is still pending");
  const pdf=Buffer.from(await (await request("/api/ticket",{headers})).arrayBuffer());
  assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
  console.log("PASS portal login, Applications, Logistics, Results and demo PDF");
}finally{await request("/api/logout",{method:"POST",headers,body:"{}"})}
