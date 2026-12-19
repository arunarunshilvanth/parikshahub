import {
  existsSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
const read = (p) => readFileSync(p, "utf8");
const pkg = JSON.parse(read("package.json"));
if (!pkg.scripts["scores:worker"]) throw Error("Start from PH-08 root");
const edits = [];
for (const name of ["applications", "logistics", "results"]) {
  const file = "services/" + name + "/src/server.ts";
  const source = read(file);
  if (source.includes('from "../portal/routes.js"')) continue;
  if (!source.includes("app.listen("))
    throw Error("Check app.listen in " + file);
  edits.push([
    file,
    'import { portalRoutes } from "../portal/routes.js";\n' +
      source.replace(
        "app.listen(",
        'app.use("/internal/portal", portalRoutes);\n\napp.listen(',
      ),
  ]);
}
const score = "services/results/scoring/store.ts";
const prev = read(score);
if (!prev.includes("PH07-WEB-%"))
  edits.push([
    score,
    prev.replace(
      "WHERE exam LIKE 'PH07-%'",
      "WHERE exam LIKE 'PH07-%' AND exam NOT LIKE 'PH07-WEB-%'",
    ),
  ]);
const env = read(".env");
for (const field of [
  "PORTAL_INTERNAL",
  "PORTAL_CANDIDATE",
  "PORTAL_ADMIN",
  "PORTAL_SCANNER",
  "PORTAL_DEMO_ID",
]) {
  if (!new RegExp("^" + field + "=", "m").test(env)) {
    const value =
      field === "PORTAL_DEMO_ID"
        ? (process.argv[2] ?? "")
        : randomBytes(field === "PORTAL_INTERNAL" ? 32 : 10).toString("hex");
    appendFileSync(".env", "\n" + field + "=" + value + "\n");
  }
  if (!read(".env.example").includes(field + "="))
    appendFileSync(".env.example", "\n" + field + "=\n");
}
if (
  !existsSync(".gitignore") ||
  !read(".gitignore").includes(".portal-accounts")
)
  appendFileSync(
    ".gitignore",
    "\n.portal-accounts/\nportal/dist/\nportal/node_modules/\n",
  );
for (const [file, text] of edits) writeFileSync(file, text);
pkg.scripts["portal:keys"] = "node --env-file=.env portal/keys.mjs";
pkg.scripts["portal:build"] = "npm --prefix portal run build";
pkg.scripts["portal:start"] = "node --env-file=.env portal/server.mjs";
if (!pkg.scripts.dev.includes("npm:portal:start"))
  pkg.scripts.dev =
    pkg.scripts.dev.replace("SCANS,SCORES ", "SCANS,SCORES,WEB ") +
    " npm:portal:start";
writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
console.log("Portal installed. Use npm run portal:keys locally.");
