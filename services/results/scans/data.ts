import "dotenv/config";
import {Pool} from "pg";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

export const db=new Pool({connectionString:process.env.RESULTS_DATABASE_URL ?? process.env.DATABASE_URL});
export const schema=()=>db.query(readFileSync("services/results/scans/schema.sql","utf8"));
export const hash=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
export const connection={host:process.env.REDIS_HOST??"127.0.0.1",port:Number(process.env.REDIS_PORT??6381)};
export const topic="scan-ingestion-v1";
export type Sheet={id:string; exam:string;candidate:string;shift:number;digest:string;
  parts:string[];state:string;answers:string|null;object_key:string|null;batch:string;hub:string};
export const partKey=(s:Sheet,i:number)=>"staging/"+s.id+"/"+i+"-"+s.parts[i];
export const finalKey=(s:Sheet)=>"sheets/"+s.exam+"/"+s.id+".png";
export async function find(id:string) {
  return (await db.query<Sheet>("SELECT * FROM results.sheet WHERE id=$1",[id])).rows[0];
}
