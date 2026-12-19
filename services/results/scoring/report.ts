import "dotenv/config";
import {db} from "../scans/data.js";
import {selectExam} from "./store.js";

async function report(){
  const exam=await selectExam(process.argv[3]);
  const candidate=process.argv[2]??"TEST-1";
  const {rows}=await db.query(`SELECT s.*,r.norm_version, r.definition->>'reason' AS reason
    FROM results.score s JOIN results.score_revision r USING (exam,version)
    WHERE exam=$1 AND candidate=$2 ORDER BY version`,[exam,candidate]);
  if(rows.length!==2) throw Error("Run scores:check first and choose a candidate from TEST-1 to TEST-10");
  const [a,b]=rows;
  console.log(exam,candidate,"shift",b.shift);
  console.table(rows.map(r=>({key:r.version,norm:r.norm_version,raw:r.raw,wrong:r.wrong,
    shiftMean:r.stats.shiftMean.toFixed(3),shiftSD:r.stats.shiftSD.toFixed(3),
    overallMean:r.stats.overallMean.toFixed(3),overallSD:r.stats.overallSD.toFixed(3),normalised:r.normalised})));
  console.log(b.reason);
  console.table(b.changes);
  console.log("Raw change", (b.raw-a.raw).toFixed(2),"Normalised change",(b.normalised-a.normalised).toFixed(2));
  console.log("The normalised mark uses your position within your shift and the overall spread. Both were recomputed.");
}
report().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.end());
