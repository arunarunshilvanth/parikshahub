import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { plan, districts, type Seat, type Snapshot } from "./plan.js";

export const db = new Pool({ connectionString: process.env.LOGISTICS_DATABASE_URL ?? process.env.DATABASE_URL });
db.on("error", (error: Error) => {
  console.error("Idle PostgreSQL connection closed", error.message);
});
export async function setup() {
  await db.query(readFileSync("services/logistics/allocation/schema.sql", "utf8"));
}

// Only seed a new exam. Never change an existing centre's inventory on retry.
export async function seed(exam: string) {
  await db.query(`WITH fresh AS (
    INSERT INTO logistics.exam(exam) VALUES ($1) ON CONFLICT DO NOTHING RETURNING exam
  ) INSERT INTO logistics.seat
    SELECT exam, 'C' || idx, district, s, n, n <= 2, n = 1
    FROM fresh CROSS JOIN unnest($2::text[]) WITH ORDINALITY AS d(district,idx)
    CROSS JOIN generate_series(1,3) s CROSS JOIN generate_series(1,4) n`, [exam, districts]);
}

export async function allocate({exam, applicants}: Snapshot) {
  if (!applicants.length) throw Error("No confirmed applicants");
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    // Concurrent workers must take turns for this exam. Other exams can proceed.
    const lock = await client.query(
      "SELECT roster IS NULL AS fresh, roster=$2::jsonb AS same FROM logistics.exam WHERE exam=$1 FOR UPDATE",
      [exam, JSON.stringify(applicants)]);
    if (!lock.rowCount) throw Error("Missing exam inventory");
    const {fresh, same} = lock.rows[0];
    if (!fresh && !same) throw Error("Roster changed after allocation. Review before reallocating.");
    if (fresh) {
      const inventory = await client.query<Seat>("SELECT * FROM logistics.seat WHERE exam=$1", [exam]);
      const rows = plan(applicants, inventory.rows).map(a => ({
        candidate:a.candidate, application:a.application, rank:a.rank, ...a.seat
      }));
      await client.query(`INSERT INTO logistics.assignment
        SELECT $1, candidate, application, centre, shift, number, rank
        FROM jsonb_to_recordset($2::jsonb) AS t(candidate text, application text,
        centre text, shift int, number int, rank int)`, [exam, JSON.stringify(rows)]);
      await client.query("UPDATE logistics.exam SET roster=$2::jsonb WHERE exam=$1",
        [exam, JSON.stringify(applicants)]);
    }
    await client.query("COMMIT");
    return fresh ? "ALLOCATED" : "REUSED";
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
