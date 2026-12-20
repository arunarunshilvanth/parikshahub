// All roles use the same isolated synthetic exam within one browser session.
import { setup } from "../services/logistics/allocation/store.ts";
import { init } from "../services/logistics/cards/core.ts";
import { schema } from "../services/results/scans/data.ts";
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
