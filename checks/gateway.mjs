// Only qa:dev uses this wrapper around the local simulator.
import {setTimeout as wait} from "node:timers/promises";
import {appendFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
process.env.GATEWAY_DELAY_MS="5000";
process.env.GATEWAY_DUPLICATE_CALLBACK="false";
const delay=Number(process.env.PH_LATE_MS??3000);
if(!Number.isInteger(delay)||delay<1000||delay>3600000) throw Error("PH_LATE_MS must be 1000..3600000");
mkdirSync("checks/local",{recursive:true});
const send=globalThis.fetch;
globalThis.fetch=async (url,options)=>{
  const r=await send(url,options);
  if(!r.ok || typeof options?.body!=="string" || !["localhost","127.0.0.1"].includes(new URL(url).hostname)) return r;
  const first=await r.clone().json().catch(()=>null);
  if(first?.result==="PROCESSED"){
    const body=options.body, time=performance.now();
    // Replay the same simulator notification. Never persist headers, names or secrets.
    void (async()=>{
      do {
        await wait(Math.max(1, Math.ceil(delay - (performance.now() - time))));
      } while (performance.now() - time < delay);
      const elapsed=Math.floor(performance.now()-time);
      const copy=await send(url,{...options,signal:AbortSignal.timeout(10000)});
      const second=await copy.json();
      const identifiers=[...body.matchAll(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/ig)]
        .map(m=>createHash("sha256").update(m[0]).digest("hex"));
      const ok=copy.ok && second.result==="DUPLICATE";
      appendFileSync("checks/local/callbacks.jsonl",JSON.stringify({identifiers,ok,elapsed,delay})+"\n");
      console.log("PH-10 replay",ok?"DUPLICATE":"unexpected response");
    })().catch(e=>console.error("Replay failed",e.message));
  }
  return r;
};
await import("../services/gateway/src/server.ts");
