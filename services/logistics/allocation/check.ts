import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Queue, QueueEvents } from "bullmq";
import { connection, queueName, startWorker } from "./worker.js";
import { districts, plan, type Seat } from "./plan.js";
import { db, allocate, setup, seed } from "./store.js";

async function check() {
  await setup();
  await seed("EXAM2026");
  const exam = "PH05-test-" + randomUUID();
  const queue = new Queue(queueName, { connection });
  const events = new QueueEvents(queueName, { connection });
  const worker = startWorker();
  try {
    await events.waitUntilReady();
    await seed(exam);
    const applicants = Array.from({length:36}, (_, i) => ({
      application: "A" + i, candidate: "P" + i, time: new Date(i).toISOString(),
      districts, ground: i >= 18, scribe: i >= 27
    }));
    const inventory = (await db.query<Seat>("SELECT * FROM logistics.seat WHERE exam=$1", [exam])).rows;
    const expected = plan(applicants, inventory);
    assert.deepEqual(plan([...applicants].reverse(), [...inventory].reverse()), expected);
    assert.equal(expected.length,36);
    assert.equal(expected[0]!.seat.district,"Hyderabad");
    for (const a of expected) {
      assert.ok(!a.ground || a.seat.ground);
      assert.ok(!a.scribe || a.seat.scribe);
      assert.equal(a.seat.district,a.districts[a.rank-1]);
    }
    console.log("PASS: preference order, repeatability and accessibility");
    const count = async () => (await db.query(
      "SELECT count(*)::int AS n FROM logistics.assignment WHERE exam=$1", [exam])).rows[0].n;
    const extra = {...applicants[0]!,candidate:"extra",application:"extra"};
    await assert.rejects(allocate({exam,applicants:[...applicants,extra]}), /Insufficient/);
    assert.equal(await count(),0);
    console.log("PASS: 37 applicants for 36 seats left 0 partial assignments");
    const results = await Promise.all([1,2].map(async () => {
      const job = await queue.add("confirmed-roster.v1",{exam,applicants},{removeOnComplete:20});
      return job.waitUntilFinished(events, 20000);
    }));
    assert.deepEqual(results.sort(),["ALLOCATED","REUSED"]);
    assert.equal(await count(),36);
    assert.equal(await allocate({exam,applicants}),"REUSED");
    console.log("PASS: two jobs, 36 distinct seats, 36 candidates, rerun reused");
  } finally {
    await worker.close();
    await events.close();
    await queue.close();
    for (const table of ["assignment","seat","exam"]) {
      await db.query("DELETE FROM logistics." + table + " WHERE exam=$1",[exam]);
    }
  }
}
check().catch(err => {console.error(err); process.exitCode = 1;}).finally(() => db.end());
