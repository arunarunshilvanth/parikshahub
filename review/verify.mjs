import express from "express";
import {valid} from "../services/logistics/cards/core.ts";
const app=express();
app.get("/verify/:token",async(req,res)=>{
  res.set("Cache-Control","no-store");
  res.json({status:await valid(req.params.token)?"VALID":"INVALID"});
});
app.listen(5005,"0.0.0.0",()=>console.log("QR verifier ready"));
