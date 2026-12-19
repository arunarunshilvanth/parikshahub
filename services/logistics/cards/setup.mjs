import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const pkg = JSON.parse(readFileSync("package.json","utf8"));
if (!pkg.scripts["seats:worker"]) throw Error("Run from the PH-05 project root");
const root = "services/logistics/cards/";
const env = readFileSync(".env","utf8");
for (const [key, val] of Object.entries({
  PH_STORAGE_USER:"phlocal", PH_STORAGE_PASSWORD:randomBytes(24).toString("hex")
})) {
  if (!new RegExp("^"+key+"=", "m").test(env)) appendFileSync(".env","\n"+key+"="+val+"\n");
}
const example = readFileSync(".env.example","utf8");
if (!example.includes("PH_STORAGE_USER=")) appendFileSync(".env.example",
  "\nPH_STORAGE_USER=phlocal\nPH_STORAGE_PASSWORD=\n");
Object.assign(pkg.scripts,{
  "cards:storage":"docker compose -p phstorage --env-file .env -f "+root+"compose.yaml up -d && node "+root+"wait.mjs",
  "cards:check":"node --import tsx "+root+"check.ts",
  "cards:worker":"node --import tsx "+root+"start.ts",
  "cards:issue":"node --import tsx "+root+"issue.ts"
});
if (!pkg.scripts.dev.includes("npm:cards:worker")) {
  pkg.scripts.dev = pkg.scripts.dev.replace("GATEWAY,SEATS ", "GATEWAY,SEATS,CARDS ")+" npm:cards:worker";
}
writeFileSync("package.json",JSON.stringify(pkg,null,2)+"\n");
