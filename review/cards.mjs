import {worker} from "../services/logistics/cards/core.ts";
import {db} from "../services/logistics/allocation/store.ts";
const consumer=worker();
await consumer.waitUntilReady();
console.log("Card worker ready");
async function stop(){await consumer.close();await db.end()}
process.once("SIGTERM",stop);
process.once("SIGINT",stop);
