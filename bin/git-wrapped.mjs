#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { analyzeCommits, resolveTimezone } from "../src/analyzer.mjs";
import { buildDemoReport } from "../src/demo-data.mjs";
import { detectDefaultAuthorEmail, escapeRegexLiteral, mineRepository } from "../src/git-miner.mjs";
import { writeReport } from "../src/renderer.mjs";
import { sanitizeHandle } from "../src/sanitizer.mjs";
import { discoverRepos } from "../src/scanner.mjs";

const PKG_PATH = new URL("../package.json", import.meta.url);
const VERSION = JSON.parse(fs.readFileSync(PKG_PATH, "utf8")).version;

const HELP_TEXT = `git-wrapped v${VERSION}
Turn local git history into a self-contained offline story deck and share card kit.

Usage:
  npx github:DKAnord/git-wrapped [options]
  git-wrapped [options]

Options:
  --dir <path>         Root directory to scan for git repos (repeatable, default: ".")
  --max-depth <n>      Max directory recursion depth (default: 3)
  --exclude <pattern>  Exclude repos by substring or * glob (repeatable)
  --year <YYYY>        Target calendar year (default: current year; --demo defaults to 2026)
  --branches           Scan all branches (--all) instead of HEAD only
  --author <regex>     Case-insensitive regex matching author name/email
                       (defaults to git config user.email; all authors if unset)
  --all-authors        Include commits from every author
  --tz <IANA>          IANA timezone for dates & rhythm heatmap (default: system/UTC)
  --anonymize-repos    Replace repo names with deterministic pseudonyms (Project Alpha, ...)
  --no-compare         Disable year-over-year comparison against the previous year
  --title <str>        Custom report title
  --handle <str>       Display handle shown in deck & share card (default: @builder)
  --out <dir>          Output directory (default: ./git-wrapped-report)
  --demo               Generate synthetic Alex Rivera showcase report (zero disk scan)
  --json-only          Write wrapped.json only (skip index.html)
  --open               Open generated index.html in the default browser
  -h, --help           Show this help message
  -v, --version        Show version
`;

function parseIntStrict(raw, flagName) {
  if (!/^\d+$/.test(String(raw))) {
    throw new Error(`${flagName} must be a non-negative integer (got "${raw}")`);
  }
  return Number.parseInt(raw, 10);
}

function buildAuthorFilter({ authorFlag, allAuthors, cwd }) {
  if (allAuthors) {
    return { regex: null, scope: "All authors" };
  }
  if (authorFlag) {
    try {
      return {
        regex: new RegExp(authorFlag, "i"),
        scope: "Filtered author pattern",
      };
    } catch (err) {
      throw new Error(`Invalid --author regex "${authorFlag}": ${err.message}`);
    }
  }
  const email = detectDefaultAuthorEmail(cwd);
  if (email) {
    return {
      regex: new RegExp(escapeRegexLiteral(email), "i"),
      scope: "Configured git user.email",
    };
  }
  return {
    regex: null,
    scope: "All authors (no git user.email detected)",
  };
}

function tryOpenReport(htmlPath) {
  try {
    if (process.platform === "darwin") {
      execFileSync("open", [htmlPath], { stdio: "ignore" });
    } else if (process.platform === "win32") {
      execFileSync("rundll32", ["url.dll,FileProtocolHandler", htmlPath], { stdio: "ignore" });
    } else {
      execFileSync("xdg-open", [htmlPath], { stdio: "ignore" });
    }
  } catch {
    // Ignore errors in headless/CI environments.
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      dir: { type: "string", multiple: true },
      "max-depth": { type: "string" },
      exclude: { type: "string", multiple: true },
      year: { type: "string" },
      branches: { type: "boolean", default: false },
      author: { type: "string" },
      "all-authors": { type: "boolean", default: false },
      tz: { type: "string" },
      "anonymize-repos": { type: "boolean", default: false },
      "no-compare": { type: "boolean", default: false },
      title: { type: "string" },
      handle: { type: "string" },
      out: { type: "string" },
      demo: { type: "boolean", default: false },
      "json-only": { type: "boolean", default: false },
      open: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.help) {
    console.log(HELP_TEXT.trimEnd());
    return;
  }
  if (values.version) {
    console.log(VERSION);
    return;
  }

  const defaultYear = values.demo ? 2026 : new Date().getFullYear();
  const year = values.year !== undefined ? parseIntStrict(values.year, "--year") : defaultYear;
  if (year < 1970 || year > 2100) {
    throw new Error(`--year must be between 1970 and 2100 (got ${year})`);
  }
  const maxDepth = values["max-depth"] !== undefined ? parseIntStrict(values["max-depth"], "--max-depth") : 3;
  const exclude = values.exclude || [];
  const allBranches = Boolean(values.branches);
  const compareYear = values["no-compare"] ? null : year - 1;
  const timezone = resolveTimezone(values.tz);
  const outDir = path.resolve(values.out || "./git-wrapped-report");
  const anonymize = Boolean(values["anonymize-repos"]);
  const jsonOnly = Boolean(values["json-only"]);

  let report;
  if (values.demo) {
    report = buildDemoReport({
      year,
      anonymize,
      title: values.title || `Git Wrapped ${year}`,
      handle: values.handle ? sanitizeHandle(values.handle) : "@alex-builds",
      timezone,
    });
  } else {
    const dirs = values.dir && values.dir.length > 0 ? values.dir : ["."];
    const repos = discoverRepos(dirs, { maxDepth, exclude });
    const authorFilter = buildAuthorFilter({
      authorFlag: values.author,
      allAuthors: Boolean(values["all-authors"]),
      cwd: repos[0]?.path || path.resolve(dirs[0]),
    });

    const allCommits = [];
    const allTags = [];
    const allWarnings = [];
    for (const repo of repos) {
      const { commits, tags, warnings } = mineRepository(repo, {
        year,
        authorRegex: authorFilter.regex,
        allBranches,
        includePrevYear: compareYear !== null,
      });
      if (commits.length > 0) allCommits.push(...commits);
      if (tags.length > 0) allTags.push(...tags);
      if (warnings && warnings.length > 0) allWarnings.push(...warnings);
    }

    report = analyzeCommits({
      commits: allCommits,
      tags: allTags,
      year,
      compareYear,
      timezone,
      anonymize,
      title: values.title || `Git Wrapped ${year}`,
      handle: values.handle ? sanitizeHandle(values.handle) : "@builder",
      authorScope: authorFilter.scope,
      sourceMode: "local",
      warnings: allWarnings,
      includeEmptyTagRepos: false,
    });
  }

  const { jsonPath, htmlPath } = writeReport({ report, outDir, jsonOnly });
  console.log(`git-wrapped ${VERSION} (${report.meta.sourceMode})`);
  console.log(`  Year / TZ : ${report.meta.year} (${report.meta.timezone})`);
  console.log(`  Summary   : ${report.totals.commits} commits · ${report.totals.activeDays} active days · ${report.totals.repos} repos`);
  if (report.yoy) {
    const sign = report.yoy.commitsDeltaPct >= 0 ? "+" : "";
    console.log(`  YoY       : ${sign}${report.yoy.commitsDeltaPct}% commits vs ${report.yoy.prevYear} (${report.yoy.prevCommits} -> ${report.totals.commits})`);
  }
  console.log(`  Archetype : ${report.archetype.name}`);
  if (report.meta.warnings.length > 0) {
    console.log(`  Warnings  : ${report.meta.warnings.length}`);
    for (const warn of report.meta.warnings.slice(0, 3)) {
      console.log(`    - ${warn}`);
    }
  }
  console.log(`  JSON      : ${path.basename(jsonPath)} written in ${path.basename(outDir)}/`);
  if (htmlPath) {
    console.log(`  HTML      : ${path.basename(htmlPath)} written in ${path.basename(outDir)}/`);
    if (values.open) tryOpenReport(htmlPath);
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
