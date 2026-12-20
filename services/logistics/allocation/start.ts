import {onShutdown} from "../../../demo/shutdown.js";
import { startWorker } from "./worker.js";
import { db } from "./store.js";

const worker = startWorker();
worker.on("ready", () => console.log("Seat worker ready"));
async function stop() {
  await worker.close();
  
}
onShutdown(db,stop);
