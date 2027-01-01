import "./scripts/ocr-assets.mjs";
import { defineConfig } from "vite";
export default defineConfig({ base: process.env.VITE_BASE ?? "./" });
