import {randomBytes} from "node:crypto";
import {existsSync,readFileSync,writeFileSync,renameSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {setTimeout as wait} from "node:timers/promises";
import {config} from "dotenv";
const envFile="/run/ph/review.env";
if(!existsSync(envFile)){
  const entries=["GATEWAY_CALLBACK_SECRET","SCAN_HUB_A","SCAN_HUB_B","PORTAL_INTERNAL","PORTAL_CANDIDATE","PORTAL_SCANNER","PORTAL_ADMIN"]
    .map(key=>key+"="+randomBytes(key.startsWith("PORTAL_")&&key!=="PORTAL_INTERNAL"?12:32).toString("hex"));
  writeFileSync(envFile+".new",entries.join("\n")+"\n",{mode:0o600});
  renameSync(envFile+".new",envFile);
}
config({path:envFile});
for(let attempt=1;;attempt++){
  const ready=await fetch(process.env.PH_STORAGE_URL+"/minio/health/ready",{signal:AbortSignal.timeout(2000)}).catch(()=>null);
  if(ready?.ok)break;
  if(attempt>=60)throw Error("MinIO did not become ready");
  await wait(1000);
}
execFileSync(process.execPath,["node_modules/prisma/build/index.js","migrate","deploy","--config","prisma.config.ts"],{stdio:"inherit"});
const {db,setup,seed,allocate}=await import("../services/logistics/allocation/store.ts");
const {schema,db:resultDb}=await import("../services/results/scans/data.ts");
const cards=await import("../services/logistics/cards/core.ts");
const scans=await import("../services/results/scans/storage.ts");
try{
  const {rows}=await db.query("SELECT to_regclass('gateway.charges') AS existing");
  if(!rows[0].existing)await db.query(readFileSync("services/gateway/schema.sql","utf8"));
  await setup();
  await cards.init();
  await schema();
  await scans.ensureBucket();
  const id=process.env.PORTAL_DEMO_ID;
  const exam="EXAM2026", application="10000000-0000-4000-8000-000000000002";
  const districts=["Hyderabad","Medchal","Sangareddy"];
  const name="Demo Candidate";
  await db.query('INSERT INTO "Candidate" (id,name,email) VALUES ($1,$2,$3) ON CONFLICT(id) DO NOTHING',
    [id,name,"demo@parikshahub.invalid"]);
  await db.query(`INSERT INTO "Application" (id,"candidateId","examId","districtPreferences","feeWaived",status,"createdAt")
    VALUES ($1,$2,$3,$4,true,'CONFIRMED','2026-01-01 00:00:00') ON CONFLICT(id) DO NOTHING`,[application,id,exam,districts]);
  await seed(exam);
  await allocate({exam,applicants:[{candidate:id,application,time:"2026-01-01T00:00:00.000Z",districts,ground:false,scribe:false}]});
  await db.query(`INSERT INTO logistics.card(exam,candidate,name,verification_base)
    VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[exam,id,name,cards.base]);
  await cards.enqueue(exam);
  console.log("Ready: migrated schemas, storage buckets, demo candidate, seat and ticket job.");
}finally{await db.end();await resultDb.end()}
