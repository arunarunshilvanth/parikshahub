import "dotenv/config";
import {readFileSync} from "node:fs";
import {db,type Sheet} from "../scans/data.js";
import {load,grade,type Definition} from "./marks.js";
const sql=(file:string)=>readFileSync("services/results/scoring/"+file+".sql","utf8");
export { schema as setup } from "../scans/data.js";
export const topic="score-revisions-v1";
export type Task={exam:string;version:1|2};
export async function selectExam(input?:string):Promise<string>{
  const exam=input??process.env.SCORE_EXAM;
  if(exam) return exam;
  const result=await db.query(`SELECT exam FROM results.sheet WHERE exam LIKE 'PH07-%' AND exam NOT LIKE 'PH07-WEB-%'
    GROUP BY exam HAVING count(*)=(SELECT expected FROM results.roster r WHERE r.exam=sheet.exam) AND bool_and(state='READY')
    ORDER BY max(received_at) DESC LIMIT 1`);
  if(!result.rows[0]) throw Error("Run npm run scans:check first");
  return result.rows[0].exam;
}
export async function run({exam,version}:Task,job:string,checkpoint?:(stage:"halfway"|"before-commit")=>Promise<void>){
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(exam) || ![1,2].includes(version)) throw Error("Expected an exam and key version");
  const definition=load(version);
  const c=await db.connect();
  try {
    await c.query("BEGIN");
    await c.query("INSERT INTO results.scoring_exam VALUES ($1) ON CONFLICT DO NOTHING",[exam]);
    await c.query("SELECT exam FROM results.scoring_exam WHERE exam=$1 FOR UPDATE",[exam]);
    const sheets=(await c.query<Sheet>(`SELECT * FROM results.sheet WHERE exam=$1
      ORDER BY id FOR SHARE`,[exam])).rows;
    const roster=(await c.query("SELECT members,expected FROM results.roster WHERE exam=$1",[exam])).rows[0];
    if(!roster || sheets.length!==roster.expected || sheets.some(s=>
      roster.members[s.candidate]!==s.shift || s.state!=="READY" || !s.answers || !s.object_key))
      throw Error("Incomplete roster or unready sheets");
    const cohort=JSON.stringify(sheets.map(s=>[s.id,s.candidate,s.shift,s.digest,s.object_key,s.answers]));
    const old=await c.query(`SELECT version,definition,cohort=$2::jsonb AS same_cohort,
      definition=$3::jsonb AS same_key FROM results.score_revision WHERE exam=$1`,[exam,cohort,JSON.stringify(definition)]);
    if(old.rows.some(r=>!r.same_cohort)) throw Error("Frozen input changed");
    const existing=old.rows.find(r=>r.version===version);
    if(existing){
      if(!existing.same_key) throw Error("Key changed under an existing version");
      await c.query("COMMIT");
      return "REUSED";
    }
    const previous:Definition|undefined=old.rows.find(r=>r.version===version-1)?.definition;
    if(version===2 && !previous) throw Error("Provisional revision is required");
    const rows=[];
    for(const s of sheets){
      rows.push({...s,...grade(s.answers!,definition.keys[s.shift]!,previous?.keys[s.shift])});
      if(checkpoint && rows.length===Math.floor(sheets.length/2)) await checkpoint("halfway");
    }
    await c.query(`INSERT INTO results.score_revision(exam,version,norm_version,definition,cohort,job)
      VALUES ($1,$2,$3,$4,$5,$6)`,[exam,version,definition.normalisation.version,JSON.stringify(definition),cohort,job]);
    const saved=await c.query(sql("compute"),[exam,version,JSON.stringify(rows)]);
    if(saved.rowCount!==sheets.length) throw Error("Incomplete results");
    if(checkpoint) await checkpoint("before-commit"); // Test-only crash point inside this transaction.
    await c.query("COMMIT");
    return "CREATED";
  } catch(e){await c.query("ROLLBACK");throw e;}
  finally{c.release();}
}
