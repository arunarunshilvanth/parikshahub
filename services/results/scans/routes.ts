import "dotenv/config";
import {Router, raw, json} from "express";
import {db, find, partKey, hash, type Sheet} from "./data.js";
import {exists,saveOnce} from "./storage.js";
export const scans=Router();
const label=(v:unknown)=>typeof v==="string" && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
const digest=(v:unknown)=>typeof v==="string" && /^[a-f0-9]{64}$/.test(v);

scans.use((req,res,next)=>{
  const hub=req.get("x-hub");
  if ((hub!=="A" && hub!=="B") || !process.env["SCAN_HUB_"+hub] ||
      req.get("x-hub-key")!==process.env["SCAN_HUB_"+hub]) return res.sendStatus(401);
  next();
});
async function missing(s:Sheet) {
  const indexes=[];
  if(s.state==="UPLOADING") for(let i=0;i<s.parts.length;i++)
    if(!await exists(partKey(s,i))) indexes.push(i);
  return indexes;
}

// Hub and batch identify a delivery. The exam and candidate identify a sheet.
scans.post("/",json({limit:"16kb"}),async(req,res)=>{
  const {exam,candidate,shift,batch,digest:sum,parts}=req.body??{};
  if(!label(exam)||!label(candidate)||!label(batch)||![1,2,3].includes(shift)||
     !digest(sum)||!Array.isArray(parts)||parts.length<1||parts.length>32||!parts.every(digest))
    return res.sendStatus(400);
  const expected=await db.query(`SELECT 1 FROM results.roster
    WHERE exam=$1 AND members -> $2::text = to_jsonb($3::int)`,[exam,candidate,shift]);
  if(!expected.rowCount) return res.status(409).json({error:"Register this candidate and shift before upload"});
  await db.query(`INSERT INTO results.sheet(exam,candidate,shift,digest,parts,hub,batch)
    VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
    [exam,candidate,shift,sum,parts,req.get("x-hub"),batch]);
  const s=(await db.query<Sheet>("SELECT * FROM results.sheet WHERE exam=$1 AND candidate=$2",[exam,candidate])).rows[0];
  if(!s || s.shift!==shift || s.digest!==sum || s.parts.join()!==parts.join())
    return res.status(409).json({error:"Conflicting sheet. Original retained."});
  res.json({id:s.id,state:s.state,missing:await missing(s)});
});

scans.param("id",async(_req,res,next,id)=>{
  if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return res.sendStatus(400);
  const s=await find(id);
  if(!s) return res.sendStatus(404);
  res.locals.sheet=s;
  next();
});
scans.put("/:id/parts/:index",raw({type:"application/octet-stream",limit:"1mb"}),async(req,res)=>{
  const s:Sheet=res.locals.sheet;
  const i=Number(req.params.index);
  if(!Number.isInteger(i)||!Buffer.isBuffer(req.body)||!req.body.length||
    hash(req.body)!==s.parts[i]) return res.sendStatus(422);
  if(s.state==="UPLOADING") await saveOnce(partKey(s,i),req.body,"application/octet-stream");
  res.sendStatus(204);
});
scans.post("/:id/finish",async(_req,res)=>{
  const s:Sheet=res.locals.sheet;
  if((await missing(s)).length) return res.status(409).json({error:"Parts missing"});
  // The worker polls this durable state. Redis outages cannot lose the request.
  await db.query("UPDATE results.sheet SET state='QUEUED' WHERE id=$1 AND state='UPLOADING'",[s.id]);
  res.status(202).json({id:s.id,state:(await find(s.id))?.state});
});
scans.get("/:id",async(_req,res)=>{
  const s:Sheet=res.locals.sheet;
  res.json({id:s.id,state:s.state,missing:await missing(s)});
});
scans.use((err:Error,_req:import("express").Request,res:import("express").Response,_next:import("express").NextFunction)=>{
  console.error("Scan request failed",err.message);
  res.sendStatus(503);
});
