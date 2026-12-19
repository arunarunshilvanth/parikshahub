import { base, init, enqueue } from "./core.js";
import { db } from "../allocation/store.js";
import { read, saveOnce } from "./storage.js";
import { objectKey } from "./pdf.js";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

// Local operator command. Missing profile details produce clearly marked sample cards.
async function main() {
  await init();
  const exam=process.env.CARD_EXAM ?? "EXAM2026";
  const {rows}=await db.query("SELECT candidate FROM logistics.assignment WHERE exam=$1 ORDER BY candidate",[exam]);
  if (!rows.length) throw Error("Run PH-05 allocation first");
  for (const {candidate} of rows) {
    let photo:string|null=null;
    const useProfile=rows.length===1 || candidate===process.env.CARD_CANDIDATE;
    const name=useProfile && process.env.CARD_NAME || "Sample candidate";
    if (useProfile && process.env.CARD_PHOTO) {
      const data=readFileSync(process.env.CARD_PHOTO);
      if (data.length>5_000_000 || ![137,255].includes(data[0]??0)) throw Error("Select a JPG or PNG under 5 MB");
      photo="photos/"+createHash("sha256").update(data).digest("hex");
      await saveOnce(photo,data,data[0]===137?"image/png":"image/jpeg");
    }
    await db.query(`INSERT INTO logistics.card(exam,candidate,name,photo,verification_base)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,[exam,candidate,name,photo,base]);
  }
  console.log("Pending cards:",await enqueue(exam));
  for (let i=0;i<60;i++) {
    const result=await db.query("SELECT * FROM logistics.card WHERE exam=$1 AND issued_at IS NOT NULL AND revoked_at IS NULL",[exam]);
    if (result.rows.length===rows.length) {
      console.log("Issued",rows.length,"of",rows.length);
      if (rows.length===1) {
        const c=result.rows[0];
        const file=join(homedir(),"ParikshaHub-ticket.pdf");
        writeFileSync(file,await read(objectKey(c)));
        console.log("Local copy:",file);
        const res=await fetch(c.verification_base+"/verify/"+c.token);
        console.log("QR verification:",await res.text());
      }
      return;
    }
    await wait(500);
  }
  throw Error("Still pending. Check the cards worker and retry cards:issue.");
}
main().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>db.end());
