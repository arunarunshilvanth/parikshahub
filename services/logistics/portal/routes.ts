import "dotenv/config";
import { Router, json } from "express";
import { db, seed } from "../allocation/store.js";
import { enqueue, base } from "../cards/core.js";
import { read } from "../cards/storage.js";
import { objectKey } from "../cards/pdf.js";
export const portalRoutes = Router();
portalRoutes.use((req, res, next) => {
  if (
    !process.env.PORTAL_INTERNAL ||
    req.get("x-internal") !== process.env.PORTAL_INTERNAL
  )
    return res.sendStatus(403);
  next();
}, json());
portalRoutes.post("/seed", async (req, res) => {
  await seed(req.body.exam);
  res.json({ ok: true });
});
portalRoutes.post("/card", async (req, res) => {
  const { exam, id, name } = req.body;
  await db.query(
    `INSERT INTO logistics.card(exam,candidate,name,verification_base)
    SELECT exam,candidate,$3,$4 FROM logistics.assignment WHERE exam=$1 AND candidate=$2
    ON CONFLICT DO NOTHING`,
    [exam, id, name, base],
  );
  const count = await enqueue(exam);
  res.json({ message: count ? "Hall ticket queued" : "No pending cards" });
});
portalRoutes.get("/:exam/:id/:kind", async (req, res) => {
  const { id, exam, kind } = req.params;
  const result = await db.query(
    `SELECT district,centre,shift,number,ground,c.token,c.issued_at,c.revoked_at
    FROM logistics.assignment a JOIN logistics.seat USING(exam,centre,shift,number)
    LEFT JOIN logistics.card c USING(exam,candidate)
    WHERE a.exam=$1 AND a.candidate=$2`,
    [exam, id],
  );
  const s = result.rows[0];
  const ready = !!s?.issued_at && !s.revoked_at;
  if (kind === "pdf") {
    if (!ready) return res.status(404).json({ error: "Ticket unavailable" });
    const pdf = await read(objectKey({ exam, token: s.token }));
    return res.type("application/pdf").send(Buffer.from(pdf));
  }
  res.json(
    s
      ? {
          centre: s.centre,
          district: s.district,
          shift: s.shift,
          seat: s.number,
          ground: s.ground,
          ready,
          revoked: !!s.revoked_at,
        }
      : {},
  );
});
