import { publish } from "./publish.js";
publish(process.argv[2] ?? "EXAM2026").catch(err => {
  console.error(err);
  process.exitCode = 1;
});
