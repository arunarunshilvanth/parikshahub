import "dotenv/config";
import { db } from "./store.js";

async function report() {
  const result = await db.query(`SELECT candidate, centre, district, shift, number AS seat,
    rank AS preference, ground, scribe FROM logistics.assignment
    JOIN logistics.seat USING (exam, centre, shift, number)
    WHERE exam=$1 ORDER BY candidate LIMIT 20`, [process.argv[2] ?? "EXAM2026"]);
  console.table(result.rows);
  if (!result.rowCount) throw Error("No assignments yet. Check the worker log.");
}
report().catch(err => {console.error(err);process.exitCode=1;}).finally(() => db.end());
