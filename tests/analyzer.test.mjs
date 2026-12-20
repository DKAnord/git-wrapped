import test from "node:test";
import assert from "node:assert/strict";
import { analyzeCommits, resolveTimezone } from "../src/analyzer.mjs";
import { classifyArchetype } from "../src/archetype.mjs";
import { buildDemoReport } from "../src/demo-data.mjs";
import { mineRepository } from "../src/git-miner.mjs";
import { EXT_LANG } from "../src/metrics.mjs";
import { createRepoAnonymizer } from "../src/sanitizer.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("analyzeCommits aggregates v2 schema fields, YoY, commitSizes, scopes, and tags", () => {
  const commits = [
    {
      repo: "alpha-app",
      fullHash: "a".repeat(40),
      hash: "a".repeat(12),
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2026-03-01T22:15:00Z", // Sun, late night, substantial (140L)
      subject: "feat(api): add paginated query handler",
      additions: 120,
      deletions: 20,
      filesChanged: 2,
      extStats: { ".ts": { added: 100, deleted: 15, touches: 1 }, ".astro": { added: 20, deleted: 5, touches: 1 } },
    },
    {
      repo: "alpha-app",
      fullHash: "b".repeat(40),
      hash: "b".repeat(12),
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2026-03-02T23:05:00Z", // Mon, late night, focused (30L)
      subject: "fix(api): guard empty cursor token",
      additions: 18,
      deletions: 12,
      filesChanged: 1,
      extStats: { ".ts": { added: 18, deleted: 12, touches: 1 } },
    },
    {
      repo: "beta-lib",
      fullHash: "c".repeat(40),
      hash: "c".repeat(12),
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2026-03-03T10:45:00Z", // Tue, daytime, mega (310L)
      subject: "refactor(core): split parser module",
      additions: 110,
      deletions: 200,
      filesChanged: 3,
      extStats: { ".zig": { added: 110, deleted: 200, touches: 3 } },
    },
    {
      repo: "beta-lib",
      fullHash: "d".repeat(40),
      hash: "d".repeat(12),
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2026-03-04T11:00:00Z", // Wed, micro (8L)
      subject: "chore: bump lockfile",
      additions: 5,
      deletions: 3,
      filesChanged: 1,
      extStats: { ".tf": { added: 5, deleted: 3, touches: 1 } },
    },
    {
      // Duplicate fullHash must be ignored globally across repos/branches
      repo: "alpha-app-mirror",
      fullHash: "a".repeat(40),
      hash: "a".repeat(12),
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2026-03-01T22:15:00Z",
      subject: "feat(api): add paginated query handler",
      additions: 120,
      deletions: 20,
      filesChanged: 2,
      extStats: { ".ts": { added: 120, deleted: 20, touches: 2 } },
    },
    {
      // Previous year commit drives YoY
      repo: "alpha-app",
      fullHash: "e".repeat(40),
      hash: "e".repeat(12),
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2025-12-30T15:30:00Z",
      subject: "docs: old year note",
      additions: 10,
      deletions: 2,
      filesChanged: 1,
      extStats: { ".md": { added: 10, deleted: 2, touches: 1 } },
    },
  ];
  const tags = [
    { repo: "alpha-app", name: "v1.0.0", isoDate: "2026-03-03T23:00:00Z", subject: "Initial release" },
    // Orphan tag in repo with 0 target-year commits must be skipped by default
    { repo: "orphan-repo", name: "v9.9.9", isoDate: "2026-06-01T12:00:00Z", subject: "Should be ignored" },
  ];

  const report = analyzeCommits({
    commits, tags, year: 2026, compareYear: 2025, timezone: "UTC", handle: "@alex-builds",
  });

  assert.equal(report.meta.schemaVersion, "2.0.0");
  assert.equal(report.meta.compareYear, 2025);
  assert.deepEqual(report.meta.warnings, []);
  assert.equal(report.totals.commits, 4);
  assert.equal(report.totals.activeDays, 4);
  assert.equal(report.totals.repos, 2);
  assert.equal(report.totals.additions, 253);
  assert.equal(report.totals.deletions, 235);
  assert.equal(report.totals.netLines, 18);
  assert.equal(report.totals.releaseTags, 1);
  assert.equal(report.totals.weekendPct, 25);
  assert.equal(report.totals.lateNightPct, 50);
  assert.equal(report.totals.atomicCommitPct, 50);
  assert.equal(report.totals.conventionalPct, 100);
  assert.equal(report.totals.medianCommitLines, 85);

  assert.ok(report.yoy);
  assert.equal(report.yoy.prevYear, 2025);
  assert.equal(report.yoy.prevCommits, 1);
  assert.equal(report.yoy.commitsDeltaPct, 300);
  assert.equal(report.yoy.monthlyPrev[11], 1);

  assert.equal(report.streaks.longest, 4);
  assert.equal(report.streaks.weekdayTotals.length, 7);
  assert.equal(report.streaks.hourTotals.length, 24);
  assert.equal(report.monthly[2].commits, 4);
  assert.equal(report.monthly[2].topRepo, "alpha-app");
  assert.ok(report.monthly[2].highlight.includes("split parser module"));
  assert.ok(report.calendarDetails["2026-03-01"]);
  assert.deepEqual(report.calendarDetails["2026-03-01"].repos, ["alpha-app"]);

  assert.deepEqual(report.commitSizes.map((b) => b.count), [1, 1, 1, 1]);
  assert.equal(report.topScopes[0].scope, "api");
  assert.equal(report.topScopes[0].count, 2);
  assert.deepEqual(report.contributors, []);

  assert.equal(report.repos[0].tags.length, 1);
  assert.equal(report.repos[0].firstCommitDate, "2026-03-01");
  assert.equal(report.repos[0].lastCommitDate, "2026-03-02");
  assert.ok(report.repos[0].topHighlights.length >= 1);
  assert.equal(report.repos[0].workTypes.feat, 1);
  assert.equal(report.repos[0].workTypes.fix, 1);
  assert.equal(report.milestones.some((m) => m.title === "v9.9.9"), false);
  assert.equal(report.milestones.some((m) => m.type === "tag" && m.title === "v1.0.0"), true);

  for (const ext of [".astro", ".zig", ".rb", ".php", ".dart", ".ex", ".exs", ".lua", ".r", ".jl", ".tf", ".hcl", ".nix", ".prisma", ".graphql", ".gql", ".proto", ".ps1", ".bat"]) {
    assert.ok(EXT_LANG[ext], `Missing EXT_LANG mapping for ${ext}`);
  }
});

test("contributors populated without emails when >1 author; yoy is null when disabled", () => {
  const report = analyzeCommits({
    commits: [
      { repo: "shared", fullHash: "1".repeat(40), hash: "1".repeat(12), authorName: "Alice Dev", authorEmail: "alice@example.invalid", isoDate: "2026-05-01T10:00:00Z", subject: "feat: one", additions: 10, deletions: 2, filesChanged: 1, extStats: {} },
      { repo: "shared", fullHash: "2".repeat(40), hash: "2".repeat(12), authorName: "Bob Dev", authorEmail: "bob@example.invalid", isoDate: "2026-05-02T11:00:00Z", subject: "fix: two", additions: 8, deletions: 1, filesChanged: 1, extStats: {} },
      { repo: "shared", fullHash: "3".repeat(40), hash: "3".repeat(12), authorName: "Alice Dev", authorEmail: "alice@example.invalid", isoDate: "2026-05-03T12:00:00Z", subject: "test: three", additions: 20, deletions: 0, filesChanged: 1, extStats: {} },
    ],
    year: 2026,
    compareYear: null,
  });

  assert.equal(report.yoy, null);
  assert.equal(report.meta.compareYear, null);
  assert.equal(report.contributors.length, 2);
  assert.equal(report.contributors[0].name, "Alice Dev");
  assert.equal(report.contributors[0].commits, 2);
  assert.equal(report.contributors[0].topRepo, "shared");
  assert.equal("email" in report.contributors[0], false);
  assert.equal("authorEmail" in report.contributors[0], false);
  assert.equal(JSON.stringify(report.contributors).includes("@"), false);
});

test("timezone shifts commit year and hour bucket accurately", () => {
  const commit = { repo: "tz-repo", fullHash: "9".repeat(40), hash: "9".repeat(12), authorName: "A", authorEmail: "a@example.invalid", isoDate: "2025-12-31T23:30:00Z", subject: "feat: midnight", additions: 5, deletions: 0, filesChanged: 1, extStats: {} };
  const reportUtc = analyzeCommits({ commits: [commit], year: 2026, timezone: "UTC" });
  const reportCph = analyzeCommits({ commits: [commit], year: 2026, timezone: "Europe/Copenhagen" });
  assert.equal(reportUtc.totals.commits, 0);
  assert.equal(reportCph.totals.commits, 1);
  assert.equal(reportCph.totals.peakHour, "00");
  assert.throws(() => resolveTimezone("Not/A_Zone"));
});

test("mineRepository handles empty repos cleanly and suppresses tags for unmatched authors", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gw-miner-test-"));
  try {
    const emptyRepo = path.join(tmp, "empty-repo");
    fs.mkdirSync(emptyRepo, { recursive: true });
    execFileSync("git", ["init", "-b", "main"], { cwd: emptyRepo, stdio: "ignore" });
    const emptyRes = mineRepository({ name: "empty-repo", path: emptyRepo }, { year: 2026 });
    assert.deepEqual(emptyRes.commits, []);
    assert.deepEqual(emptyRes.tags, []);
    assert.deepEqual(emptyRes.warnings, []);

    const otherRepo = path.join(tmp, "other-repo");
    fs.mkdirSync(otherRepo, { recursive: true });
    execFileSync("git", ["init", "-b", "main"], { cwd: otherRepo, stdio: "ignore" });
    fs.writeFileSync(path.join(otherRepo, "index.js"), "export const x = 1;\n", "utf8");
    execFileSync("git", ["add", "index.js"], { cwd: otherRepo, stdio: "ignore" });
    const env = {
      ...process.env,
      GIT_AUTHOR_NAME: "Other", GIT_AUTHOR_EMAIL: "other@example.invalid", GIT_AUTHOR_DATE: "2026-04-01T12:00:00Z",
      GIT_COMMITTER_NAME: "Other", GIT_COMMITTER_EMAIL: "other@example.invalid", GIT_COMMITTER_DATE: "2026-04-01T12:00:00Z",
    };
    execFileSync("git", ["commit", "-m", "feat: other"], { cwd: otherRepo, env, stdio: "ignore" });
    execFileSync("git", ["tag", "-a", "v2.0.0", "-m", "Other release"], { cwd: otherRepo, env, stdio: "ignore" });
    const filtered = mineRepository({ name: "other-repo", path: otherRepo }, { year: 2026, authorRegex: /alex@example\.invalid/i });
    assert.deepEqual(filtered.commits, []);
    assert.deepEqual(filtered.tags, []);
    assert.deepEqual(filtered.warnings, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("createRepoAnonymizer is deterministic across input orders", () => {
  const a1 = createRepoAnonymizer(["zeta-tool", "alpha-core", "mid-lib"]);
  const a2 = createRepoAnonymizer(["mid-lib", "zeta-tool", "alpha-core"]);
  assert.equal(a1.mapName("alpha-core"), "Project Alpha");
  assert.equal(a1.mapName("mid-lib"), "Project Beta");
  assert.equal(a1.mapName("zeta-tool"), "Project Gamma");
  assert.deepEqual(a1.entries(), a2.entries());
});

test("classifyArchetype picks Midnight Architect and Dawn Sprinter accurately", () => {
  const nightMap = Array.from({ length: 7 }, () => Array(24).fill(0));
  nightMap[2][22] = 40;
  nightMap[3][23] = 20;
  const night = classifyArchetype({
    heatmap: nightMap,
    languages: [{ name: "TypeScript", sharePct: 90 }],
    workTypes: [{ key: "feat", pct: 80 }],
    streaks: { longest: 4 },
    totals: { commits: 60, additions: 500, deletions: 80, repos: 2, releaseTags: 1, activeDays: 20, avgCommitsPerActiveDay: 3, peakHour: "22" },
    monthly: Array.from({ length: 12 }, () => ({ commits: 5 })),
  });
  assert.equal(night.id, "midnight-architect");
  assert.equal(night.scores.length, 6);

  const dawnMap = Array.from({ length: 7 }, () => Array(24).fill(0));
  dawnMap[1][6] = 40;
  dawnMap[4][7] = 20;
  const dawn = classifyArchetype({
    heatmap: dawnMap,
    languages: [{ name: "Go", sharePct: 92 }],
    workTypes: [{ key: "feat", pct: 85 }],
    streaks: { longest: 5 },
    totals: { commits: 60, additions: 500, deletions: 80, repos: 2, releaseTags: 1, activeDays: 20, avgCommitsPerActiveDay: 3, peakHour: "06" },
    monthly: Array.from({ length: 12 }, () => ({ commits: 5 })),
  });
  assert.equal(dawn.id, "dawn-sprinter");
});

test("buildDemoReport produces deterministic v2 showcase with YoY and diverse sizes", () => {
  const r1 = buildDemoReport({ year: 2026 });
  const r2 = buildDemoReport({ year: 2026 });
  assert.deepEqual(r1, r2);
  assert.equal(r1.meta.schemaVersion, "2.0.0");
  assert.equal(r1.meta.handle, "@alex-builds");
  assert.equal(r1.meta.sourceMode, "demo");
  assert.equal(r1.meta.compareYear, 2025);
  assert.equal(r1.totals.repos, 6);
  assert.ok(r1.totals.commits >= 700);
  assert.ok(r1.streaks.longest >= 19);
  assert.equal(r1.totals.releaseTags, 6);
  assert.ok(r1.yoy && r1.yoy.prevCommits >= 500);
  assert.ok(r1.commitSizes.every((b) => b.count > 0));
  assert.ok(r1.topScopes.length >= 4);
  assert.deepEqual(r1.contributors, []);
});
