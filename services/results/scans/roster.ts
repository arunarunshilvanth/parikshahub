import {db} from "./data.js";

export type Member={candidate:string;shift:number};
const label=(s:unknown)=>typeof s==="string" && /^[a-zA-Z0-9_-]{1,80}$/.test(s);

export async function register(exam:string, people:Member[]){
  if(!label(exam)||!Array.isArray(people)||!people.length||
     !people.every(p=>p && label(p.candidate) && [1,2,3].includes(p.shift))||
     new Set(people.map(p=>p.candidate)).size!==people.length) return 400;
  const members=JSON.stringify(Object.fromEntries(people.map(p=>[p.candidate,p.shift])));
  // First writer wins. An identical retry in a different order is safe.
  await db.query(`INSERT INTO results.roster(exam,members,expected)
    SELECT $1,$2::jsonb,$3 WHERE NOT EXISTS (
      SELECT 1 FROM results.sheet WHERE exam=$1 AND ($2::jsonb -> candidate) IS DISTINCT FROM to_jsonb(shift)
    ) ON CONFLICT DO NOTHING`,[exam,members,people.length]);
  const same=await db.query("SELECT 1 FROM results.roster WHERE exam=$1 AND members=$2::jsonb",[exam,members]);
  return same.rowCount?200:409;
}
