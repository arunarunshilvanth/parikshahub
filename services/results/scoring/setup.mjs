import {readFileSync,writeFileSync} from "node:fs";
const pkg=JSON.parse(readFileSync("package.json","utf8"));
if (!pkg.scripts?.["scans:worker"]) throw Error("Start in the PH-07 project root");
const run="node --import tsx services/results/scoring/";
Object.assign(pkg.scripts,{
  "scores:worker":run+"worker.ts",
  "scores:check":run+"check.ts",
  "scores:report":run+"report.ts"
});
if(!pkg.scripts.dev.includes("npm:scores:worker"))
  pkg.scripts.dev=pkg.scripts.dev.replace("CARDS,SCANS ","CARDS,SCANS,SCORES ")+" npm:scores:worker";
writeFileSync("package.json",JSON.stringify(pkg,null,2)+"\n");
console.log("Scoring scripts registered. Restart npm run dev.");
