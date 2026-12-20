import type {Pool} from "pg";
// In the single-process deployment, workers share pools. Drain them all first.
const drains: Array<()=>Promise<void>>=[];
const pools=new Set<Pool>();
let stopping=false;
export function onShutdown(pool:Pool,drain:()=>Promise<void>){
  pools.add(pool);
  drains.push(drain);
}
async function shutdown(){
  if(stopping)return;
  stopping=true;
  const timeout=setTimeout(()=>process.exit(1),25000);
  const jobs=await Promise.allSettled(drains.map(fn=>fn()));
  const connections=await Promise.allSettled([...pools].map(pool=>pool.end()));
  clearTimeout(timeout);
  process.exit([...jobs,...connections].some(result=>result.status==="rejected")?1:0);
}
process.once("SIGTERM",shutdown);
process.once("SIGINT",shutdown);
