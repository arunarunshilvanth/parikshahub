import {readFileSync} from "node:fs";

export type Definition={
  version:number; reason:string; keys:Record<string,string[]>;
  normalisation:{version:number;method:string;decimals:number;zeroSpread:string};
};
export function load(v:1|2) {
  const key:Definition=JSON.parse(readFileSync("services/results/scoring/v"+v+".json","utf8"));
  const norm=key.normalisation;
  if(key.version!==v || !key.reason || norm.version!==v || norm.method!=="population-z" ||
     norm.decimals!==2 || norm.zeroSpread!=="overall-mean") throw Error("Invalid revision metadata");
  for (const shift of [1,2,3]) {
    const paper=key.keys[shift];
    if(paper?.length!==150 || !paper.every(k=>k==="DROP" ||
      (/^[ABCD]{1,4}$/.test(k) && new Set(k).size===k.length))) throw Error("Invalid shift key");
  }
  return key;
}

// Quarter marks keep the raw total exact. A dropped question takes priority over a blank.
export function units(answer:string,key:string) {
  if(key==="DROP") return 4;
  if(answer==="_") return 0;
  return key.includes(answer)?4:-1;
}
export function grade(answers:string,paper:string[],previous?:string[]) {
  if(!/^[ABCD_]{150}$/.test(answers)||paper.length!==150) throw Error("Invalid paper");
  let total=0,wrong=0;
  const changes=[];
  for(const [i,key] of paper.entries()){
    const answer=answers[i]!;
    const points=units(answer,key);
    total+=points;
    if(points<0) wrong++;
    const old=previous?.[i];
    if(old && old!==key) {
      const before=units(answer,old);
      changes.push({question:i+1,answer:answer==="_"?"blank":answer,old,key,
        before:before/4,after:points/4,delta:(points-before)/4});
    }
  }
  return {raw:total/4,wrong,changes};
}
