import "dotenv/config";
import { Pool } from "pg";
import { Queue } from "bullmq";

// Applications owns this read. Logistics receives only the frozen exam roster.
export async function publish(exam: string) {
  const source = new Pool({connectionString: process.env.DATABASE_URL});
  source.on("error", (error: Error) => {
    console.error("Idle PostgreSQL connection closed", error.message);
  });
  const queue = new Queue("logistics-allocate-v1", { connection: {
    host: process.env.REDIS_HOST ?? "127.0.0.1",
    port: Number(process.env.REDIS_PORT ?? 6381)
  }});
  try {
    const { rows } = await source.query(`
      SELECT id AS application, "candidateId" AS candidate,
        "createdAt" AS time, "districtPreferences" AS districts,
        "accessibilityRequired" AS ground
      FROM "Application" WHERE "examId"=$1 AND status='CONFIRMED'
      ORDER BY "createdAt", id COLLATE "C"`, [exam]);
    if (!rows.length) throw Error("No confirmed applications for " + exam);
    const scribes = new Set((process.env.SCRIBE_CANDIDATE_IDS ?? "").split(",").map(x => x.trim()));
    const applicants = rows.map(p => ({ ...p, time:p.time.toISOString(), scribe:scribes.has(p.candidate) }));
    const job = await queue.add("confirmed-roster.v1", {exam, applicants}, {
      attempts:3, backoff:{type:"exponential",delay:500}, removeOnComplete:20, removeOnFail:20
    });
    console.log("Published", applicants.length, "confirmed applications. Job", job.id);
  } finally { await queue.close(); await source.end(); }
}
