// The free demo keeps immutable object bytes in its temporary PostgreSQL cluster.
import { Pool } from "pg";
const db = new Pool({connectionString:process.env.DATABASE_URL,max:3});
db.on("error",err=>console.error(err.message));
export async function ensureBucket(){
  await db.query("CREATE TABLE IF NOT EXISTS demo_objects (name text PRIMARY KEY, body bytea NOT NULL)");
}
export async function exists(key:string){
  return !!(await db.query("SELECT 1 FROM demo_objects WHERE name=$1",[key])).rowCount;
}
export async function saveOnce(key:string,body:Uint8Array,_type:string){
  await db.query("INSERT INTO demo_objects VALUES($1,$2) ON CONFLICT DO NOTHING",[key,Buffer.from(body)]);
}
export async function read(key:string):Promise<Uint8Array>{
  const row=(await db.query("SELECT body FROM demo_objects WHERE name=$1",[key])).rows[0];
  if(!row) throw Error("Missing object");
  return row.body;
}
export async function list(prefix:string):Promise<string[]>{
  return (await db.query("SELECT name FROM demo_objects WHERE starts_with(name,$1) ORDER BY name",[prefix])).rows.map(row=>row.name);
}
