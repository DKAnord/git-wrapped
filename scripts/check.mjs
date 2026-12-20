import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_LINES = 400;
const SOURCE_EXTS = new Set([".js", ".mjs", ".css", ".py", ".sql"]);
const SKIP_DIRS = new Set([".git", "node_modules", "coverage", "git-wrapped-report"]);

const CDN_PATTERNS = [
  ["https://", "fonts."].join(""),
  ["unpkg", ".com"].join(""),
  ["jsde", "livr"].join(""),
  ["cdn", "js"].join(""),
  ['<script src="', "http"].join(""),
  ['<link href="', "http"].join(""),
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(ROOT);
const failures = [];
const lineReport = [];

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const ext = path.extname(file);
  const content = fs.readFileSync(file, "utf8");

  if (SOURCE_EXTS.has(ext)) {
    const lines = content.split("\n").length - (content.endsWith("\n") ? 1 : 0);
    lineReport.push({ rel, lines });
    if (lines >= MAX_LINES) {
      failures.push(`Modularity gate failed: ${rel} has ${lines} lines (must be < ${MAX_LINES})`);
    }
  }

  if (rel !== "scripts/check.mjs" && (SOURCE_EXTS.has(ext) || ext === ".html")) {
    const lower = content.toLowerCase();
    for (const pat of CDN_PATTERNS) {
      if (lower.includes(pat.toLowerCase())) {
        failures.push(`Offline CDN gate failed: ${rel} contains "${pat}"`);
      }
    }
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
for (const field of ["dependencies", "optionalDependencies", "peerDependencies"]) {
  const deps = pkg[field];
  if (deps && typeof deps === "object" && Object.keys(deps).length > 0) {
    failures.push(`Zero-dependency gate failed: package.json declares ${field}: ${Object.keys(deps).join(", ")}`);
  }
}

lineReport.sort((a, b) => b.lines - a.lines);
console.log("Source file line counts (limit < 400):");
for (const item of lineReport) {
  console.log(`  ${String(item.lines).padStart(3, " ")}  ${item.rel}`);
}

if (failures.length > 0) {
  console.error("\nChecks failed:");
  for (const msg of failures) console.error(`  - ${msg}`);
  process.exit(1);
}

console.log(`\nModularity, zero-dependency & offline checks passed (${lineReport.length} source files).`);
