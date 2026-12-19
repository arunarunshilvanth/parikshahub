import { worker } from "./core.js";
const name=process.argv[2]!;
if (!name.startsWith("ph06-test-")) throw Error("Only for isolated test queues");
let writes=0;
worker(name,async ()=>{
  if (++writes===5) {
    process.send?.("after-upload");
    await new Promise<void>(()=>{});
  }
});
