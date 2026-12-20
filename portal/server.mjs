import express from "express";
import { randomBytes, createHash } from "node:crypto";
import {Pool} from "pg";
import {valid} from "../services/logistics/cards/core.ts";
const app=express(), sessions=new Map();
const internal=process.env.PORTAL_INTERNAL;
const random=()=>randomBytes(24).toString("hex");
const db=new Pool({connectionString:process.env.DATABASE_URL,max:3});
db.on("error",()=>console.error("Portal database connection closed"));
const digest=key=>createHash("sha256").update(key).digest("hex");
const profiles=async()=> (await db.query('SELECT c.id,c.name FROM "Candidate" c JOIN portal_accounts a ON a.candidate=c.id WHERE NOT a.practice ORDER BY c."createdAt" DESC')).rows;
const roles=["candidate","scanner","admin"];
let writes=0;
setInterval(()=>{
  writes=0;
  for(const [key,user] of sessions) if(user.expires<Date.now()) sessions.delete(key);
},60000).unref();
app.disable("x-powered-by");
app.get("/healthz",async (_req,res)=>{
  const ready=await Promise.all([5001,5002,5003,5004].map(port=>fetch("http://127.0.0.1:"+port+"/health",{signal:AbortSignal.timeout(3000)}).then(r=>r.ok).catch(()=>false)));
  res.sendStatus(ready.every(Boolean)?200:503);
});
app.get("/verify/:token",async(req,res)=>{
  const token=req.params.token;
  const ok=/^[a-f0-9-]{36}$/i.test(token) && await valid(token);
  res.set("Cache-Control","no-store").json({status:ok?"VALID":"INVALID"});
});
function fail(message, code = 400) {
  throw Object.assign(new Error(message), { code });
}
async function api(port, path, body, pdf = false) {
  const options = {
    signal: AbortSignal.timeout(35000),
    headers: { "x-internal": internal, "Content-Type": "application/json" },
  };
  if (body) {
    options.method = "POST";
    options.body = JSON.stringify(body);
  }
  const r = await fetch("http://127.0.0.1:" + port + path, options);
  if (r.ok && pdf) return Buffer.from(await r.arrayBuffer());
  const reply = await r.json().catch(() => ({}));
  if (!r.ok)
    fail(reply.error || "Service " + port + " returned " + r.status, r.status);
  return reply;
}
const apps = (p, b) => api(5001, "/internal/portal/" + p, b);
const logistics = (p, b, pdf) => api(5002, "/internal/portal/" + p, b, pdf);
const results = (p, b) => api(5003, "/internal/portal/" + p, b);
const sid = (req) => req.headers.cookie?.match(/(?:^|; *)ph=([a-f0-9]+)/)?.[1];
function signIn(req, res, role, id, staff=false) {
  sessions.delete(sid(req));
  const token = random();
  sessions.set(token, { role, id, staff, expires: Date.now() + 8 * 3600000 });
  res.cookie("ph", token, {
    sameSite: "strict",
    secure: true, httpOnly: true,
    maxAge: 8 * 3600000,
  });
}
app.use("/api", express.json({ limit: "8kb" }), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method === "POST" && req.get("x-portal") !== "1")
    return res.sendStatus(403);
  next();
});
app.use("/api", (req,res,next)=>{
  if(req.method==="POST" && ++writes>240) return res.status(429).json({error:"Demo busy. Retry in a minute."});
  next();
});
async function register(req,res,practice){
  const name=practice?"Practice Candidate":req.body.name?.trim?.();
  const email=practice?random()+"@example.invalid":req.body.email?.trim?.().toLowerCase();
  if(!name || !/^[a-zA-Z .'-]{2,60}$/.test(name)) fail("Use a fictional name with Latin letters.");
  if(!email || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Enter a valid test email.");
  const key=random(), scanner=practice?random():null, admin=practice?random():null;
  const result=await db.query(`WITH c AS (
    INSERT INTO "Candidate"(id,name,email) SELECT gen_random_uuid()::text,$1,$2
    WHERE (SELECT count(*) FROM portal_accounts)<500
    ON CONFLICT(email) DO NOTHING RETURNING id)
    INSERT INTO portal_accounts(candidate,practice,candidate_hash,scanner_hash,admin_hash)
    SELECT id,$3,$4,$5,$6 FROM c RETURNING candidate`,
    [name,email,practice,digest(key),scanner&&digest(scanner),admin&&digest(admin)]);
  if(!result.rowCount) fail("Email already registered or practice capacity reached.",409);
  signIn(req,res,"candidate",result.rows[0].candidate);
  res.json({key,scanner,admin});
}
app.post("/api/register",(req,res)=>register(req,res,false));
app.post("/api/practice",(req,res)=>register(req,res,true));
app.post("/api/login",async(req,res)=>{
  const {role,key}=req.body;
  if(!roles.includes(role)||typeof key!=="string"||!key.trim()) fail("Check your role and access key.",401);
  const value=key.trim();
  const staff=role!=="candidate" && value===process.env["PORTAL_"+role.toUpperCase()];
  const id=staff?(await profiles())[0]?.id:(await db.query(
    "SELECT candidate FROM portal_accounts WHERE "+role+"_hash=$1",[digest(value)])).rows[0]?.candidate;
  if(!id) fail(staff?"Register a candidate before signing in as staff.":"Check your role and access key.",401);
  signIn(req,res,role,id,staff);
  res.json({ok:true});
});
app.use("/api", (req, res, next) => {
  const session = sessions.get(sid(req));
  if (!session || session.expires < Date.now())
    return res.status(401).json({ error: "Sign in to continue." });
  res.locals.user = session;
  next();
});
app.post("/api/logout", (req, res) => {
  sessions.delete(sid(req));
  res.clearCookie("ph");
  res.json({ ok: true });
});
app.post("/api/select", async (req,res)=>{
  const user=res.locals.user;
  if(!user.staff || !(await profiles()).some(p=>p.id===req.body.id)) fail("Access denied",403);
  user.id=req.body.id;
  res.json({ok:true});
});
async function state({ role, id }) {
  const person = await apps(id);
  const exam = person.exam;
  const seat = exam ? await logistics(exam + "/" + id + "/status") : {};
  const batch = "PH07-WEB-" + id;
  const result = await results("status", { exam: batch, role, id });
  return { person, exam, seat, result, batch };
}
app.get("/api/state", async (_req, res) => {
  const user = res.locals.user;
  const { person, seat, result } = await state(user);
  if (user.role !== "candidate") delete person.email;
  res.json({
    role: user.role,
    id: user.id,
    person,
    seat,
    result,
    profiles: user.staff ? await profiles() : user.role==="candidate" ? [] : [{id:user.id,name:person.name}],
  });
});
app.get("/api/ticket", async (_req, res) => {
  const user = res.locals.user;
  if (user.role !== "candidate") fail("Access denied", 403);
  const p = await apps(user.id);
  if (!p.exam) fail("No application");
  const pdf = await logistics(p.exam + "/" + user.id + "/pdf", undefined, true);
  res.attachment("ParikshaHub-ticket.pdf").send(pdf);
});
app.post("/api/action", async (req, res) => {
  const { role, id } = res.locals.user;
  const { action } = req.body;
  const { person: p, exam, seat, result, batch } = await state({ role, id });
  if (role === "candidate") {
    if (action === "apply" && !exam)
      return res.json(
        await apps("apply", {
          id,
          districts: req.body.districts,
          accessible: req.body.accessible,
        }),
      );
    if (action === "pay" && p.status === "PENDING" && !p.waived) {
      const { payment } = await api(5001, "/api/v1/payments/initiate", {
        applicationId: p.application,
      });
      const response = await api(
        5001,
        "/api/v1/payments/" + payment.id + "/submit",
        {},
      );
      return res.json({
        message: response.reason
          ? "Waiting for the gateway callback. This page updates automatically."
          : "Payment submitted. Checking confirmation…",
      });
    }
  }
  if (role === "admin" && p.status === "CONFIRMED") {
    if (action === "allocate") {
      await logistics("seed", { exam });
      return res.json(await apps("publish", { exam }));
    }
    if (action === "card" && seat.centre)
      return res.json(await logistics("card", { exam, id, name: p.name }));
    if (action === "release")
      return res.json(await results("release", { exam: batch }));
    if (
      ["v1", "v2"].includes(action) &&
      result.counts.READY === result.expected &&
      !result.released
    ) {
      if (action === "v2" && !result.versions.length)
        fail("Score the provisional key first");
      return res.json(
        await results("grade", {
          exam: batch,
          version: action === "v1" ? 1 : 2,
        }),
      );
    }
  }
  if (
    role === "scanner" &&
    seat.ready &&
    ["pause", "resume", "replay"].includes(action)
  ) {
    return res.json(
      await results("scan", {
        mode: action,
        id,
        exam: batch,
        shift: seat.shift,
      }),
    );
  }
  fail("Action unavailable for this role or stage", 403);
});
app.use((error, _req, res, _next) => {
  const code = Number.isInteger(error.code) ? error.code : 503;
  res
    .status(code)
    .json({
      error:
        code === 503
          ? "A service is unavailable. Please refresh."
          : error.message,
    });
});
app.use(express.static("portal/dist"));
app.listen(Number(process.env.WEB_PORT), "0.0.0.0", () =>
  console.log("Public demo ready"),
);
