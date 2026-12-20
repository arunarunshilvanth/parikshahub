import {readFileSync} from "node:fs";
import {Pool} from "pg";
import { setup } from "../services/logistics/allocation/store.ts";
import { init } from "../services/logistics/cards/core.ts";
import { schema } from "../services/results/scans/data.ts";
const bootstrap=new Pool({connectionString:process.env.DATABASE_URL,max:1});
const client=await bootstrap.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(709, 102)");
  for (const [table,path] of [['"Candidate"','prisma/migrations/20261219102627_init_applications/migration.sql'],['gateway.charges','services/gateway/schema.sql']]){
    if(!(await client.query("SELECT to_regclass($1) AS present",[table])).rows[0].present)
      await client.query(readFileSync(path,"utf8"));
  }
  await client.query(`CREATE TABLE IF NOT EXISTS portal_accounts(
    candidate text PRIMARY KEY REFERENCES "Candidate"(id), practice boolean NOT NULL,
    candidate_hash text UNIQUE NOT NULL,scanner_hash text UNIQUE,admin_hash text UNIQUE,
    CHECK ((practice AND scanner_hash IS NOT NULL AND admin_hash IS NOT NULL)
       OR (NOT practice AND scanner_hash IS NULL AND admin_hash IS NULL)))`);
  await client.query("COMMIT");
} finally {client.release(true);await bootstrap.end();}
await setup();
await init();
await schema();
for (const file of [
  "services/applications/src/server.ts", "services/logistics/src/server.ts",
  "services/results/src/server.ts", "services/gateway/src/server.ts",
  "services/logistics/allocation/start.ts", "review/cards.mjs",
  "services/results/scans/worker.ts", "services/results/scoring/worker.ts",
  "portal/server.mjs"
]) await import("../" + file);
