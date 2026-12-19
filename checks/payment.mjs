import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";
import {createHash,randomUUID} from "node:crypto";
import {readFileSync,existsSync} from "node:fs";
import {Pool} from "pg";
async function post(path,body,status){
  const r=await fetch("http://127.0.0.1:5001/"+path,{method:"POST",signal:AbortSignal.timeout(12000),
    headers:{"content-type":"application/json", "x-internal":process.env.PORTAL_INTERNAL},body:JSON.stringify(body)});
  assert.ok(status.includes(r.status),path+" returned "+r.status+" (start npm run qa:dev)");
  return r.json();
}
export async function payment(){
  const {candidate}=await post("api/v1/candidates",{name:"Practice Candidate",email:randomUUID()+"@example.invalid"},[201]);
  await post("internal/portal/apply",{id:candidate.id,districts:["Hyderabad","Medchal","Sangareddy"],accessible:false},[200]);
  const db=new Pool({connectionString:process.env.DATABASE_URL});
  try{
    const app=(await db.query('SELECT id FROM "Application" WHERE "candidateId"=$1 AND "examId"=$2',[candidate.id,"WEB-"+candidate.id])).rows[0];
    const start=()=>post("api/v1/payments/initiate",{applicationId:app.id},[200,201]);
    const {payment:p}=await start();
    assert.equal((await start()).payment.id,p.id);
    const answer=await post("api/v1/payments/"+p.id+"/submit",{},[202]);
    assert.equal(answer.reason,"GATEWAY_TIMEOUT");
    assert.equal(answer.status,"PENDING");
    const path="checks/local/callbacks.jsonl";
    const delay=Number(process.env.PH_LATE_MS??3000);
    const until=Date.now()+delay+20000;
    const snapshot=async()=> (await db.query(`SELECT p.id,p.status,p."updatedAt",p."amountPaise",a.status AS application,
      g.reference,g.status AS charge,g.amount_paise FROM "Payment" p JOIN "Application" a ON a.id=p."applicationId"
      LEFT JOIN gateway.charges g ON g.idempotency_key=p."idempotencyKey" AND g.reference::text=p."gatewayReference"
      WHERE a.id=$1`,[app.id])).rows;
    let before;
    while(Date.now()<until){
      const rows=await snapshot();
      if(rows.length===1 && rows[0].status==="SUCCESS" && rows[0].reference){
        before??=rows;
        const ids=[p.id,app.id,rows[0].reference].map(x=>createHash("sha256").update(x).digest("hex"));
        const proof=existsSync(path)&&readFileSync(path,"utf8").trim().split("\n").filter(Boolean)
          .map(x=>JSON.parse(x)).find(e=>e.identifiers.some(id=>ids.includes(id)));
        if(proof){
          assert.ok(proof.ok && proof.delay===delay && proof.elapsed>=delay-2,"Duplicate callback failed or delay differs");
          assert.deepEqual(rows,before);
          assert.equal(rows[0].application,"CONFIRMED");
          assert.equal(rows[0].charge,"SUCCESS");
          assert.equal(rows[0].amountPaise,50000);
          assert.equal(Number(rows[0].amount_paise),50000);
          const total=await db.query("SELECT count(*)::int AS n FROM gateway.charges WHERE idempotency_key=$1",[p.idempotencyKey]);
          assert.equal(total.rows[0].n,1);
          console.log("PASS timeout, PROCESSED then DUPLICATE after",proof.elapsed,"ms, one INR 500 charge");
          return;
        }
      }
      await wait(300);
    }
    throw Error("No matching replay receipt. Check qa:dev gateway logs and PH_LATE_MS.");
  }finally{await db.end()}
}
