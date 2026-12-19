#!/usr/bin/env node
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
Turn local git history into a self-contained offline 7-chapter story deck and 1200x675 share card.

Usage:
  git-wrapped [options]

Options:
  --dir <path>         Root directory to scan for git repos (repeatable, default: ".")
  --max-depth <n>      Max directory recursion depth (default: 3)
  --year <YYYY>        Target calendar year (default: 2026)
  --author <regex>     Case-insensitive regex matching author name/email
                       (defaults to git config user.email; all authors if unset)
  --all-authors        Include commits from every author
  --tz <IANA>          IANA timezone for dates & rhythm heatmap (default: system/UTC)
  --anonymize-repos    Replace repo names with deterministic pseudonyms (Project Alpha, ...)
  --title <str>        Custom report title
  --handle <str>       Display handle shown in deck & share card (default: @builder)
  --out <dir>          Output directory (default: ./git-wrapped-report)
  --demo               Generate synthetic Alex Rivera showcase report (zero disk scan)
  --json-only          Write wrapped.json only (skip index.html)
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

function main() {
  const { values } = parseArgs({
    options: {
      dir: { type: "string", multiple: true },
      "max-depth": { type: "string" },
      year: { type: "string" },
      author: { type: "string" },
      "all-authors": { type: "boolean", default: false },
      tz: { type: "string" },
      "anonymize-repos": { type: "boolean", default: false },
      title: { type: "string" },
      handle: { type: "string" },
      out: { type: "string" },
      demo: { type: "boolean", default: false },
      "json-only": { type: "boolean", default: false },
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

  const year = values.year !== undefined ? parseIntStrict(values.year, "--year") : 2026;
  if (year < 1970 || year > 2100) {
    throw new Error(`--year must be between 1970 and 2100 (got ${year})`);
  }
  const maxDepth = values["max-depth"] !== undefined ? parseIntStrict(values["max-depth"], "--max-depth") : 3;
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
    const repos = discoverRepos(dirs, { maxDepth });
    const authorFilter = buildAuthorFilter({
      authorFlag: values.author,
      allAuthors: Boolean(values["all-authors"]),
      cwd: repos[0]?.path || path.resolve(dirs[0]),
    });

    const allCommits = [];
    const allTags = [];
    for (const repo of repos) {
      const { commits, tags } = mineRepository(repo, { year, authorRegex: authorFilter.regex });
      if (commits.length > 0 || tags.length > 0) {
        allCommits.push(...commits);
        allTags.push(...tags);
      }
    }

    report = analyzeCommits({
      commits: allCommits,
      tags: allTags,
      year,
      timezone,
      anonymize,
      title: values.title || `Git Wrapped ${year}`,
      handle: values.handle ? sanitizeHandle(values.handle) : "@builder",
      authorScope: authorFilter.scope,
      sourceMode: "local",
    });
  }

  const { jsonPath, htmlPath } = writeReport({ report, outDir, jsonOnly });
  console.log(`git-wrapped ${VERSION} (${report.meta.sourceMode})`);
  console.log(`  Year / TZ : ${report.meta.year} (${report.meta.timezone})`);
  console.log(`  Summary   : ${report.totals.commits} commits · ${report.totals.activeDays} active days · ${report.totals.repos} repos`);
  console.log(`  Archetype : ${report.archetype.name}`);
  console.log(`  JSON      : ${path.basename(jsonPath)} written in ${path.basename(outDir)}/`);
  if (htmlPath) {
    console.log(`  HTML      : ${path.basename(htmlPath)} written in ${path.basename(outDir)}/`);
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
