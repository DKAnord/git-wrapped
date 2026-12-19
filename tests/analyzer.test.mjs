import test from "node:test";
import assert from "node:assert/strict";
import { analyzeCommits, resolveTimezone } from "../src/analyzer.mjs";
import { classifyArchetype } from "../src/archetype.mjs";
import { buildDemoReport } from "../src/demo-data.mjs";
import { createRepoAnonymizer } from "../src/sanitizer.mjs";

test("analyzeCommits aggregates velocity, streaks, heatmap, languages, work types, and tags", () => {
  const commits = [
    {
      repo: "alpha-app",
      hash: "aaa1111",
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2026-03-01T22:15:00Z",
      subject: "feat(api): add paginated query handler",
      additions: 120,
      deletions: 20,
      filesChanged: 2,
      extStats: { ".ts": { added: 100, deleted: 15, touches: 1 }, ".md": { added: 20, deleted: 5, touches: 1 } },
    },
    {
      repo: "alpha-app",
      hash: "bbb2222",
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2026-03-02T23:05:00Z",
      subject: "fix(api): guard empty cursor token",
      additions: 18,
      deletions: 12,
      filesChanged: 1,
      extStats: { ".ts": { added: 18, deleted: 12, touches: 1 } },
    },
    {
      repo: "beta-lib",
      hash: "ccc3333",
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2026-03-03T22:45:00Z",
      subject: "refactor(core): split parser module",
      additions: 40,
      deletions: 95,
      filesChanged: 3,
      extStats: { ".py": { added: 40, deleted: 95, touches: 3 } },
    },
    {
      // Previous year commit should be filtered out strictly
      repo: "alpha-app",
      hash: "ddd4444",
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: "2025-12-31T23:30:00Z",
      subject: "chore: old year commit",
      additions: 10,
      deletions: 2,
      filesChanged: 1,
      extStats: { ".ts": { added: 10, deleted: 2, touches: 1 } },
    },
  ];
  const tags = [
    { repo: "alpha-app", name: "v1.0.0", isoDate: "2026-03-03T23:00:00Z", subject: "Initial release" },
  ];

  const report = analyzeCommits({ commits, tags, year: 2026, timezone: "UTC", handle: "@alex-builds" });

  assert.equal(report.totals.commits, 3);
  assert.equal(report.totals.activeDays, 3);
  assert.equal(report.totals.repos, 2);
  assert.equal(report.totals.additions, 178);
  assert.equal(report.totals.deletions, 127);
  assert.equal(report.totals.netLines, 51);
  assert.equal(report.totals.releaseTags, 1);
  assert.equal(report.streaks.longest, 3);
  assert.equal(report.streaks.current, 3);
  assert.equal(report.monthly[2].commits, 3);
  assert.equal(report.heatmap.length, 7);
  assert.equal(report.heatmap[0].length, 24);
  assert.equal(report.languages[0].name, "TypeScript");
  assert.equal(report.languages[1].name, "Python");
  assert.equal(report.workTypes.find((w) => w.key === "feat").count, 1);
  assert.equal(report.workTypes.find((w) => w.key === "fix").count, 1);
  assert.equal(report.workTypes.find((w) => w.key === "refactor").count, 1);
  assert.equal(report.milestones.some((m) => m.type === "tag" && m.title === "v1.0.0"), true);
});

test("timezone shifts commit year and hour bucket accurately", () => {
  const reportUtc = analyzeCommits({
    commits: [{ repo: "tz-repo", hash: "1", authorName: "A", authorEmail: "a@example.invalid", isoDate: "2025-12-31T23:30:00Z", subject: "feat: midnight", additions: 5, deletions: 0, filesChanged: 1, extStats: {} }],
    year: 2026,
    timezone: "UTC",
  });
  const reportCph = analyzeCommits({
    commits: [{ repo: "tz-repo", hash: "1", authorName: "A", authorEmail: "a@example.invalid", isoDate: "2025-12-31T23:30:00Z", subject: "feat: midnight", additions: 5, deletions: 0, filesChanged: 1, extStats: {} }],
    year: 2026,
    timezone: "Europe/Copenhagen",
  });
  assert.equal(reportUtc.totals.commits, 0);
  assert.equal(reportCph.totals.commits, 1);
  assert.equal(reportCph.totals.peakHour, "00");
  assert.throws(() => resolveTimezone("Not/A_Zone"));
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

test("buildDemoReport produces rich deterministic synthetic 2026 showcase", () => {
  const r1 = buildDemoReport({ year: 2026 });
  const r2 = buildDemoReport({ year: 2026 });
  assert.deepEqual(r1, r2);
  assert.equal(r1.meta.handle, "@alex-builds");
  assert.equal(r1.meta.sourceMode, "demo");
  assert.equal(r1.totals.repos, 6);
  assert.ok(r1.totals.commits >= 700);
  assert.ok(r1.streaks.longest >= 19);
  assert.equal(r1.totals.releaseTags, 6);
});
