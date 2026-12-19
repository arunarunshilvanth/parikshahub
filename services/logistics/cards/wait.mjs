import {setTimeout as sleep} from "node:timers/promises";
for(let i=0; i<45; i++) {
  try {
    const result=await fetch("http://127.0.0.1:9010/minio/health/ready",{signal:AbortSignal.timeout(1000)});
    if(result.ok) { console.log("MinIO ready"); process.exit(0); }
  } catch {}
  await sleep(1000);
}
throw Error("MinIO is not ready. Check Docker Desktop and port 9010.");
