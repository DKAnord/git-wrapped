import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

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
      createElement: () => ({ width: 0, height: 0, getContext: () => null, setAttribute() {}, style: {} }),
      getElementById: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
    },
    localStorage: { getItem: () => null, setItem() {} },
    navigator: {},
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of files) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), ctx, { filename: rel });
  }
  return ctx.GW;
}

test("getPasteCommand includes -c core.quotePath=false across single and multi-repo commands", () => {
  const GW = loadBrowserModules(["web/js/loader.js", "web/js/paste-analyzer.js"]);
  for (const os of ["posix", "powershell"]) {
    for (const scope of ["single", "multi"]) {
      const cmd = GW.pasteAnalyzer.getPasteCommand({ os, scope, year: 2026 });
      assert.ok(
        cmd.includes("git -c core.quotePath=false"),
        `Expected -c core.quotePath=false in ${os}/${scope}: ${cmd}`,
      );
    }
  }
});

test("paste-analyzer parses space-separated +0100 TZ offsets, skips [redacted-*] scopes, and folds authors case-insensitively", () => {
  const GW = loadBrowserModules(["web/js/loader.js", "web/js/paste-analyzer.js"]);
  const h1 = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
  const h2 = "b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3";
  const h3 = "c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4";

  // 1) Plain log with space-separated +0200 TZ offset: 2026-06-10 00:30:00 +0200 == 2026-06-09T22:30:00Z
  const plainLog = [
    `${h1} 2026-06-10 00:30:00 +0200 feat(router): handle edge route`,
    `${h2} 2026-06-11 14:15:00 -0400 fix(ops@example.org): scrub email scope`,
  ].join("\n");

  const parsed = GW.pasteAnalyzer.parseGitLogText(plainLog);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].isoDate, "2026-06-10T00:30:00+02:00");
  assert.equal(parsed[0].subject, "feat(router): handle edge route");
  assert.equal(parsed[1].isoDate, "2026-06-11T14:15:00-04:00");

  const utcReport = GW.pasteAnalyzer.buildReportFromPaste({
    text: plainLog,
    year: 2026,
    timezone: "UTC",
  });
  // In UTC, 2026-06-10 00:30:00 +0200 lands on 2026-06-09 hour 22!
  assert.equal(utcReport.calendar["2026-06-09"], 1);
  assert.equal(utcReport.totals.conventionalPct, 100);
  // [redacted-email] scope must be excluded from topScopes while "router" is kept
  assert.deepEqual(
    JSON.parse(JSON.stringify(utcReport.topScopes.map((s) => s.scope))),
    ["router"],
  );

  // 2) Case-insensitive authorMap folding: single author with mixed casing -> contributors === []
  const singleAuthorMixedCase = [
    `>>>${h1}|2026-03-10 10:00:00 +0100|Alex Rivera|feat(core): init`,
    `>>>${h2}|2026-03-11 11:00:00 +0100|alex rivera|fix(core): patch`,
  ].join("\n");
  const singleRep = GW.pasteAnalyzer.buildReportFromPaste({
    text: singleAuthorMixedCase,
    year: 2026,
    timezone: "Europe/Copenhagen",
  });
  assert.deepEqual(JSON.parse(JSON.stringify(singleRep.contributors)), []);

  // Multi-author with mixed casing folds Alex Rivera + alex rivera into 2 commits alongside Sam Lee
  const multiAuthorLog = [
    singleAuthorMixedCase,
    `>>>${h3}|2026-03-12 12:00:00 +0100|Sam Lee|test(core): add suite`,
  ].join("\n");
  const multiRep = GW.pasteAnalyzer.buildReportFromPaste({
    text: multiAuthorLog,
    year: 2026,
    timezone: "Europe/Copenhagen",
  });
  assert.equal(multiRep.contributors.length, 2);
  assert.equal(multiRep.contributors[0].name, "Alex Rivera");
  assert.equal(multiRep.contributors[0].commits, 2);
  assert.equal(multiRep.contributors[1].name, "Sam Lee");
  assert.equal(multiRep.contributors[1].commits, 1);
});

test("drawShareCard redacts repository names inside custom taglines when hideRepos is enabled", () => {
  const GW = loadBrowserModules(["web/js/loader.js", "web/js/card.js"]);
  const drawnTexts = [];
  const fakeGradient = { addColorStop() {} };
  const fakeCtx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    createLinearGradient: () => fakeGradient,
    createRadialGradient: () => fakeGradient,
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    closePath() {},
    fill() {},
    stroke() {},
    measureText: (s) => ({ width: String(s || "").length * 8 }),
    fillText(str) {
      drawnTexts.push(String(str));
    },
  };
  const fakeCanvas = { width: 1200, height: 675, getContext: () => fakeCtx };
  const report = {
    meta: { year: 2026, handle: "@alex" },
    totals: { commits: 120, activeDays: 60, repos: 2, releaseTags: 2 },
    monthly: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, label: "Jan", commits: 10 })),
    streaks: { longest: 10 },
    languages: [{ name: "TypeScript", color: "#5f9ea0", sharePct: 100 }],
    repos: [
      { name: "stealth-payments", commits: 80, sharePct: 66.7 },
      { name: "internal-core", commits: 40, sharePct: 33.3 },
    ],
    archetype: { name: "Steady Craftsperson", tagline: "Steady craft" },
  };

  GW.card.drawShareCard(fakeCanvas, report, {
    hideRepos: true,
    tagline: "Scaling stealth-payments and internal-core in 2026",
  });
  const allHidden = drawnTexts.join("\n");
  assert.equal(allHidden.includes("stealth-payments"), false);
  assert.equal(allHidden.includes("internal-core"), false);
  assert.ok(allHidden.includes("Private Repo #1"));
  assert.ok(allHidden.includes("Private Repo #2"));

  drawnTexts.length = 0;
  GW.card.drawShareCard(fakeCanvas, report, {
    hideRepos: false,
    tagline: "Scaling stealth-payments and internal-core in 2026",
  });
  assert.ok(drawnTexts.join("\n").includes("stealth-payments"));
});
