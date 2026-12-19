// Add commands without changing the project's existing scripts or other dependencies.
import { readFileSync, writeFileSync } from "node:fs";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
if (pkg.name !== "parikshahub") throw Error("Run from the ParikshaHub root");
const base = "tsx services/logistics/allocation/";
Object.assign(pkg.scripts, {
  "seats:check": base+"check.ts",
  "seats:worker": base+"start.ts",
  "seats:publish": "tsx services/applications/allocation/send.ts",
  "seats:report": base+"report.ts"
});
if (!pkg.scripts.dev.includes("npm:seats:worker")) {
  pkg.scripts.dev += " npm:seats:worker";
  pkg.scripts.dev = pkg.scripts.dev.replace("RESULTS,GATEWAY ", "RESULTS,GATEWAY,SEATS ");
}
writeFileSync("package.json", JSON.stringify(pkg,null,2)+"\n");
