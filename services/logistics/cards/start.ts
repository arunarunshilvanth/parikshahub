import express from "express";
import { init, valid, worker } from "./core.js";
import { db } from "../allocation/store.js";

async function main() {
  await init();
  const w=worker();
  const api=express();
  api.get("/verify/:token",async (req,res)=>{
    res.set("Cache-Control","no-store");
    try { res.json({status: await valid(req.params.token)?"VALID":"INVALID"}); }
    catch { res.status(503).json({status:"UNAVAILABLE"}); }
  });
  const server=api.listen(5005,"127.0.0.1",()=>console.log("Card worker and QR verifier ready on 5005"));
  async function close() { server.close(); await w.close(); await db.end(); }
  process.once("SIGINT",close);
  process.once("SIGTERM",close);
}
main().catch(err=>{console.error(err);process.exit(1);});
