import fs from "node:fs";
const html = fs.readFileSync("studio.html", "utf8"),
  src = fs
    .readFileSync("../../src/atmosphere.js", "utf8")
    .replace("export const Atmosphere", "const Atmosphere");
fs.writeFileSync(
  process.argv[2] || "Atmosphere.html",
  html.replace(
    '<script type="module">import { Atmosphere } from "../../src/atmosphere.js";',
    () => "<script>" + src,
  ),
);
