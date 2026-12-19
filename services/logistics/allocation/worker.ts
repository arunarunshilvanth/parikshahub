import "dotenv/config";
import { Worker } from "bullmq";
import { allocate } from "./store.js";
import type { Snapshot } from "./plan.js";

export const connection = {
  host: process.env.REDIS_HOST ?? "127.0.0.1",
  port: Number(process.env.REDIS_PORT ?? 6381)
};
export const queueName = "logistics-allocate-v1";

export function startWorker() {
  const worker = new Worker<Snapshot>(queueName, async job => {
    console.log("Allocation", job.id, job.data.exam);
    return allocate(job.data);
  }, { connection, concurrency: 2 });
  worker.on("failed", (job, err) => console.error(job?.id, err.message));
  worker.on("error", err => console.error(err.message));
  return worker;
}
