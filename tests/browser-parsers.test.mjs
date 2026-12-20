import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadBrowserModules(files) {
  const ctx = {
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Map,
    Set,
    Error,
    Intl,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout,
    clearTimeout,
    document: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => null,
        setAttribute() {},
        style: {},
      }),
      getElementById: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
    },
    localStorage: { getItem: () => null, setItem() {} },
    navigator: {},
    Blob: class FakeBlob { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL: () => "blob:mock", revokeObjectURL() {} },
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of files) {
    const code = fs.readFileSync(path.join(ROOT, rel), "utf8");
    vm.runInContext(code, ctx, { filename: rel });
  }
  return ctx.GW;
}

const TOK_NPM = `${["np", "m_"].join("")}AbCdEfGhIjKlMnOpQr1234`;
const TOK_ANTH = `${["sk-", "ant-"].join("")}api03_1234567890abcdef`;
const TOK_GLPAT = `${["gl", "pat-"].join("")}abcdef1234567890`;
const TOK_PK = `${["pk_", "live_"].join("")}AbCdEf1234567890`;
const TOK_SKL = `${["sk_", "live_"].join("")}AbCdEf1234567890`;
const TOK_JWT = `${["ey", "J"].join("")}hbGciOiJIUzI1NiJ9.${["ey", "J"].join("")}zdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c`;
const TOK_AUTH_URL = `${["ht", "tps://"].join("")}bob:hunter2@example.invalid/org/repo.git`;
const LAN_IP = ["192", "168", "10", "5"].join(".");
const POSIX_HOME = `/${["ho", "me"].join("")}/alice/work/.env`;

test("browser loader sanitizes secrets and normalizes v1.0.0 wrapped.json to v2.0.0", () => {
  const GW = loadBrowserModules(["web/js/loader.js"]);
  const dirty = [
    "alice@example.org", TOK_NPM, TOK_ANTH, TOK_GLPAT, TOK_PK, TOK_SKL,
    TOK_JWT, TOK_AUTH_URL, LAN_IP, POSIX_HOME,
  ].join(" ");
  const clean = GW.loader.sanitizeClientText(dirty);

  for (const needle of ["alice@example.org", TOK_NPM, TOK_ANTH, TOK_GLPAT, TOK_PK, TOK_SKL, TOK_JWT, "bob:hunter2@", LAN_IP, POSIX_HOME]) {
    assert.equal(clean.includes(needle), false, `Expected "${needle}" to be scrubbed`);
  }
  assert.ok(clean.includes("https://[redacted-auth]@example.invalid/org/repo.git"));

  const v1 = {
    meta: { schemaVersion: "1.0.0", year: 2026, handle: "@v1dev", title: "Legacy Report", sourceMode: "local" },
    totals: { commits: 10, activeDays: 5, repos: 1, additions: 100, deletions: 20, netLines: 80, peakHour: "22", peakWeekday: "Wed" },
    monthly: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, label: "M", commits: i === 0 ? 10 : 0, additions: 100, deletions: 20, activeDays: 5 })),
    heatmap: Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (__, h) => (d === 5 && h === 22 ? 4 : 0))),
    heatmapMax: 4,
    calendar: { "2026-01-10": 4 },
    streaks: { longest: 3, current: 1, activeDays: 5, longestGapDays: 2 },
    languages: [{ name: "TypeScript", color: "#5f9ea0", lines: 120, touches: 4, sharePct: 100 }],
    workTypes: [{ key: "feat", label: "Features", color: "#dca95d", count: 10, pct: 100 }],
    repos: [{ name: "old-repo", commits: 10, sharePct: 100, additions: 100, deletions: 20, activeDays: 5, topLanguage: "TypeScript", releaseTags: 0, monthly: Array(12).fill(0) }],
    biggestDays: [{ date: "2026-01-10", commits: 4, additions: 50, deletions: 10, repos: ["old-repo"], highlight: "feat: v1 day" }],
    milestones: [],
    archetype: { id: "midnight-architect", name: "Midnight Architect", color: "#dca95d", traits: [], scores: [] },
  };
  const norm = GW.loader.normalizeReport(v1);
  assert.equal(norm.yoy, null);
  assert.equal(norm.commitSizes.length, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(norm.topScopes)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(norm.contributors)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(norm.meta.warnings)), []);
  assert.equal(norm.streaks.weekdayTotals.length, 7);
  assert.equal(norm.streaks.hourTotals.length, 24);
  assert.ok(norm.calendarDetails["2026-01-10"]);
  assert.ok(norm.repos[0].workTypes);
});

test("browser paste-analyzer generates commands, handles CRLF/renames/binary/dedup/YoY/anonymization", () => {
  const GW = loadBrowserModules(["web/js/loader.js", "web/js/paste-analyzer.js"]);

  for (const os of ["posix", "powershell"]) {
    for (const scope of ["single", "multi"]) {
      const cmd = GW.pasteAnalyzer.getPasteCommand({ os, scope, year: 2026 });
      assert.ok(cmd.includes("--numstat"));
      assert.ok(cmd.includes("2025-01-01"));
      assert.ok(cmd.includes("2026-12-31"));
    }
  }

  const h1 = "1".repeat(40);
  const h2 = "2".repeat(40);
  const h3 = "3".repeat(40);
  const log = [
    "===REPO:alpha-service===",
    `>>>${h1}|2025-11-12T19:00:00Z|Alex Rivera|chore(deps): seed previous year`,
    "10\t2\tsrc/old.ts",
    `>>>${h2}|2026-03-14T22:15:00Z|Alex Rivera|feat(api): add handler`,
    "40\t5\tsrc/{old.ts => new.ts}",
    "-\t-\tassets/logo.png",
    // Duplicate hash should be ignored
    `>>>${h2}|2026-03-14T22:15:00Z|Alex Rivera|feat(api): add handler`,
    "40\t5\tsrc/new.ts",
    "===REPO:beta-ui===",
    `>>>${h3}|2026-03-15T23:00:00Z|Alex Rivera|fix(ui): repair contact alice@example.org`,
    "12\t8\tsrc/app.astro",
  ].join("\r\n");

  const parsed = GW.pasteAnalyzer.parseGitLogText(log);
  assert.ok(parsed.length >= 3);

  const report = GW.pasteAnalyzer.buildReportFromPaste({ text: log, year: 2026, anonymize: true, timezone: "UTC" });
  assert.equal(report.meta.schemaVersion, "2.0.0");
  assert.equal(report.meta.sourceMode, "paste");
  assert.equal(report.meta.anonymized, true);
  assert.equal(report.totals.commits, 2);
  assert.equal(report.totals.repos, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(report.repos.map((r) => r.name).sort())), ["Project Alpha", "Project Beta"]);
  assert.ok(report.yoy && report.yoy.prevCommits === 1);
  assert.equal(JSON.stringify(report).includes("alice@example.org"), false);
  assert.equal(JSON.stringify(report).includes("alpha-service"), false);
  assert.throws(() => GW.pasteAnalyzer.buildReportFromPaste({ text: log, year: 2024 }), /2026|2025/);
});

test("card-formats escapes XML and enforces privacy mode in README SVG and LinkedIn caption", () => {
  const GW = loadBrowserModules(["web/js/card.js", "web/js/card-formats.js"]);
  const report = {
    meta: { year: 2026, handle: "@alex<dev>&co" },
    totals: { commits: 420, activeDays: 180, repos: 3, releaseTags: 4 },
    yoy: { prevYear: 2025, commitsDeltaPct: 24.5, prevCommits: 337 },
    monthly: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, label: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i], commits: i === 9 ? 75 : 30 })),
    streaks: { longest: 19, current: 4 },
    languages: [{ name: "TypeScript", color: "#5f9ea0", sharePct: 60 }, { name: "Rust", color: "#d48263", sharePct: 40 }],
    repos: [
      { name: "secret-core", commits: 220, sharePct: 52.4 },
      { name: "internal-api", commits: 140, sharePct: 33.3 },
    ],
    archetype: { name: "Midnight <Architect> & Builder", tagline: "Ship & refine", color: "#dca95d" },
  };

  const svgHidden = GW.cardFormats.buildReadmeSvg(report, { theme: "dark", hideRepos: true, handle: "@alex<dev>&co" });
  assert.ok(svgHidden.includes("<svg"));
  assert.ok(svgHidden.includes("Privacy Mode"));
  assert.equal(svgHidden.includes("secret-core"), false);
  assert.equal(svgHidden.includes("internal-api"), false);
  assert.equal(svgHidden.includes("@alex<dev>"), false);
  assert.ok(svgHidden.includes("@alex&lt;dev&gt;&amp;co"));
  assert.deepEqual(svgHidden.match(/https?:\/\/[^\s"'<>]+/gi) || [], ["http://www.w3.org/2000/svg"]);

  const svgLight = GW.cardFormats.buildReadmeSvg(report, { theme: "light", hideRepos: false, handle: "@alex" });
  assert.ok(svgLight.includes("secret-core"));
  assert.deepEqual(svgLight.match(/https?:\/\/[^\s"'<>]+/gi) || [], ["http://www.w3.org/2000/svg"]);

  const capHidden = GW.cardFormats.buildLinkedInCaption(report, { hideRepos: true, handle: "@alex" });
  assert.equal(capHidden.includes("secret-core"), false);
  assert.equal(capHidden.includes("internal-api"), false);
  assert.ok(capHidden.includes("420"));

  const capShown = GW.cardFormats.buildLinkedInCaption(report, { hideRepos: false, handle: "@alex" });
  assert.ok(capShown.includes("secret-core"));
});
