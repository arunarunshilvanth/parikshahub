import {readFileSync,writeFileSync,appendFileSync} from "node:fs";
import {randomBytes} from "node:crypto";

const pkg=JSON.parse(readFileSync("package.json","utf8"));
const entry="services/results/src/server.ts";
let src=readFileSync(entry,"utf8");
if (!pkg.scripts?.["cards:worker"] || !src.includes("app.listen("))
  throw Error("Expected the PH-06 root and Results server with app.listen");
if (!src.includes('from "../scans/routes.js"')) {
  src='import { scans } from "../scans/routes.js";\n'+src.replace("app.listen(",
    'app.use("/api/v1/scans", scans);\n\napp.listen(');
  writeFileSync(entry,src);
}
for(const file of [".env",".env.example"]) {
  const source=readFileSync(file,"utf8");
  for(const hub of ["A","B"]) {
    const key="SCAN_HUB_"+hub;
    if(!new RegExp("^"+key+"=","m").test(source))
      appendFileSync(file,"\n"+key+"="+(file===".env"?randomBytes(32).toString("hex"):"")+"\n");
  }
}
const root="node --import tsx services/results/scans/";
pkg.scripts["scans:worker"]=root+"worker.ts";
pkg.scripts["scans:check"]=root+"check.ts";
if(!pkg.scripts.dev.includes("npm:scans:worker"))
  pkg.scripts.dev=pkg.scripts.dev.replace("SEATS,CARDS ","SEATS,CARDS,SCANS ")+" npm:scans:worker";
writeFileSync("package.json",JSON.stringify(pkg,null,2)+"\n");
console.log("Results scan routes and worker configured.");
