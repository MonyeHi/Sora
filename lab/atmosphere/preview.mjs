import { chromium } from "playwright-core";
import fs from "node:fs";
export async function browser() {
  return chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: [
      "--no-sandbox",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
}
export const source = () =>
  fs
    .readFileSync("../../src/atmosphere.js", "utf8")
    .replace("export const Atmosphere", "const Atmosphere") +
  "\nwindow.A=Atmosphere;";
