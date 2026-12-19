import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDemoReport } from "../src/demo-data.mjs";
import { writeDocs } from "../src/renderer.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(ROOT, "docs");
const report = buildDemoReport({ year: 2026 });
const outputPath = writeDocs(report, outDir);
console.log(`Built offline demo: ${path.relative(ROOT, outputPath)} (${report.totals.commits} synthetic commits)`);
