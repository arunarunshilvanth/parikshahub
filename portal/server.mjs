import express from "express";
import { randomBytes, createHash } from "node:crypto";
import {
  mkdirSync,
  writeFileSync,
  existsSync,
  readFileSync,
  readdirSync,
} from "node:fs";
const app = express(),
  sessions = new Map();
const internal = process.env.PORTAL_INTERNAL;
if (!internal) throw Error("Run portal/setup.mjs first");
const accounts = ".portal-accounts/";
mkdirSync(accounts, { recursive: true });
const digest = (key) => createHash("sha256").update(key).digest("hex");
const random = () => randomBytes(24).toString("hex");
const demo = process.env.PORTAL_DEMO_ID;
const names = () => [
  ...(demo ? [{ name: "Existing candidate", id: demo }] : []),
  ...readdirSync(accounts)
    .filter((x) => /^[0-9a-f]{64}$/.test(x))
    .map((x) => JSON.parse(readFileSync(accounts + x, "utf8"))),
];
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
function signIn(req, res, role, id) {
  sessions.delete(sid(req));
  const token = random();
  sessions.set(token, { role, id, expires: Date.now() + 8 * 3600000 });
  res.cookie("ph", token, {
    sameSite: "strict",
    httpOnly: true,
    maxAge: 8 * 3600000,
  });
}
app.use("/api", express.json({ limit: "8kb" }), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method === "POST" && req.get("x-portal") !== "1")
    return res.sendStatus(403);
  next();
});
app.post("/api/login", (req, res) => {
  const { role, key } = req.body;
  if (
    !["candidate", "admin", "scanner"].includes(role) ||
    typeof key !== "string" ||
    !key
  )
    fail("Enter your role key.", 401);
  let id = demo;
  if (key !== process.env["PORTAL_" + role.toUpperCase()]) {
    const file = accounts + digest(key);
    if (role !== "candidate" || !existsSync(file))
      fail("Check your role and access key.", 401);
    id = JSON.parse(readFileSync(file, "utf8")).id;
  }
  if (!id) fail("Configure your demo candidate.");
  signIn(req, res, role, id);
  res.json({ ok: true });
});
app.post("/api/register", async (req, res) => {
  const { name, email } = req.body;
  if (typeof name !== "string" || !/^[a-zA-Z .'-]{2,60}$/.test(name.trim()))
    fail("Use a demo name with Latin letters.");
  const { candidate } = await api(5001, "/api/v1/candidates", { name, email });
  const key = random();
  writeFileSync(
    accounts + digest(key),
    JSON.stringify({ id: candidate.id, name: candidate.name }),
    { flag: "wx", mode: 0o600 },
  );
  signIn(req, res, "candidate", candidate.id);
  res.json({ key });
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
app.post("/api/select", (req, res) => {
  const user = res.locals.user;
  if (user.role === "candidate" || !names().some((p) => p.id === req.body.id))
    fail("Access denied", 403);
  user.id = req.body.id;
  res.json({ ok: true });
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
    profiles: user.role === "candidate" ? [] : names(),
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
          ? "A service is unavailable. Check Terminal 1 and refresh."
          : error.message,
    });
});
app.use(express.static("portal/dist"));
app.listen(5173, "127.0.0.1", () =>
  console.log("Portal http://127.0.0.1:5173"),
);
