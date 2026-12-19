import { analyzeCommits } from "./analyzer.mjs";

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEMO_REPOS = [
  {
    name: "tempo-cli",
    weight: 0.24,
    exts: [".ts", ".ts", ".ts", ".ts", ".js", ".md"],
    subjects: [
      "feat(cli): add streaming table formatter",
      "feat(watch): support debounced reload mode",
      "fix(parser): preserve quoted flag arguments",
      "refactor(core): split command runner modules",
      "test(cli): cover stdin piping edge cases",
      "docs(readme): document exit codes and presets",
      "chore(deps): tighten node engine constraint",
    ],
  },
  {
    name: "lattice-orm",
    weight: 0.19,
    exts: [".ts", ".ts", ".ts", ".sql", ".ts", ".md"],
    subjects: [
      "feat(query): compile lateral join projections",
      "fix(pool): guard retry backoff on reset",
      "refactor(schema): unify column codec registry",
      "test(sql): verify migration rollback order",
      "feat(diff): generate safe index drop plans",
      "docs(guide): add transaction isolation examples",
      "chore(bench): refresh 100k row fixture",
    ],
  },
  {
    name: "northstar-ui",
    weight: 0.16,
    exts: [".tsx", ".tsx", ".css", ".css", ".ts", ".html"],
    subjects: [
      "feat(tokens): add editorial light theme palette",
      "fix(focus): trap keyboard focus in dialog",
      "refactor(grid): simplify responsive card track",
      "feat(chart): animate bar hover indicators",
      "test(a11y): verify landmark contrast ratios",
      "docs(storybook): add keyboard nav notes",
    ],
  },
  {
    name: "pytrace-lite",
    weight: 0.16,
    exts: [".py", ".py", ".py", ".py", ".py", ".md"],
    subjects: [
      "feat(span): emit structured flamegraph JSON",
      "fix(async): propagate trace context in gather",
      "refactor(sampler): extract rate limiter helper",
      "test(trace): validate nested exception tags",
      "feat(export): add zero-dep NDJSON sink",
      "chore(lint): tighten typing annotations",
    ],
  },
  {
    name: "cargo-audit-kit",
    weight: 0.13,
    exts: [".rs", ".rs", ".rs", ".rs", ".toml", ".md"],
    subjects: [
      "feat(scan): parse lockfile workspace aliases",
      "fix(report): handle yanked crate metadata",
      "refactor(graph): drop redundant clone calls",
      "test(parser): add malformed lockfile fixtures",
      "docs(cli): clarify offline advisory mode",
    ],
  },
  {
    name: "pulse-router",
    weight: 0.12,
    exts: [".go", ".go", ".go", ".go", ".sh", ".md"],
    subjects: [
      "feat(route): support weighted canary splits",
      "fix(tls): drain idle listeners on reload",
      "refactor(mw): flatten middleware chain",
      "test(proxy): check backpressure timeout path",
      "chore(build): trim static binary size",
    ],
  },
];

const MONTHLY_TARGET = [42, 49, 64, 58, 72, 66, 48, 53, 79, 86, 68, 57];

function pickWeighted(rng, list) {
  const total = list.reduce((sum, item) => sum + item.weight, 0);
  let cursor = rng() * total;
  for (const item of list) {
    cursor -= item.weight;
    if (cursor <= 0) return item;
  }
  return list[list.length - 1];
}

function daysInMonth(year, month1) {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function pickHour(rng) {
  const r = rng();
  // Distinct late-evening builder signature (~42% in 21:00–03:59).
  if (r < 0.34) return 21 + Math.floor(rng() * 3); // 21, 22, 23
  if (r < 0.44) return Math.floor(rng() * 2); // 00, 01
  if (r < 0.62) return 9 + Math.floor(rng() * 4); // 09-12
  if (r < 0.86) return 14 + Math.floor(rng() * 5); // 14-18
  return 19 + Math.floor(rng() * 2); // 19-20
}

export function buildDemoReport({
  year = 2026,
  anonymize = false,
  title = "",
  handle = "@alex-builds",
  timezone = "UTC",
} = {}) {
  const rng = mulberry32(20260419);
  const commits = [];
  let seq = 1;

  for (let m = 1; m <= 12; m += 1) {
    const dim = daysInMonth(year, m);
    const count = MONTHLY_TARGET[m - 1];
    for (let i = 0; i < count; i += 1) {
      // Cluster commits naturally across active days with a stronger October sprint.
      const burstBias = m === 10 && i < 14 ? 14 : 1 + Math.floor(rng() * dim);
      const day = Math.min(dim, burstBias);
      const hour = pickHour(rng);
      const min = Math.floor(rng() * 60);
      const repo = pickWeighted(rng, DEMO_REPOS);
      const subject = repo.subjects[Math.floor(rng() * repo.subjects.length)];
      const additions = 12 + Math.floor(rng() * (subject.startsWith("feat") ? 210 : 88));
      const deletions = 4 + Math.floor(rng() * (subject.startsWith("refactor") ? 145 : 46));
      const extPick = repo.exts[Math.floor(rng() * repo.exts.length)];
      const ext = extPick === ".test.ts" ? ".ts" : extPick;
      const secondaryExt = repo.exts[Math.floor(rng() * repo.exts.length)];
      const secClean = secondaryExt === ".test.ts" ? ".ts" : secondaryExt;

      const extStats = {
        [ext]: { added: Math.round(additions * 0.72), deleted: Math.round(deletions * 0.7), touches: 1 + Math.floor(rng() * 3) },
      };
      if (secClean !== ext) {
        extStats[secClean] = {
          added: Math.round(additions * 0.28),
          deleted: Math.round(deletions * 0.3),
          touches: 1,
        };
      }

      commits.push({
        repo: repo.name,
        hash: (seq++).toString(16).padStart(7, "0"),
        authorName: "Alex Rivera",
        authorEmail: "alex@example.invalid",
        isoDate: `${year}-${pad2(m)}-${pad2(day)}T${pad2(hour)}:${pad2(min)}:00Z`,
        subject,
        additions,
        deletions,
        filesChanged: 1 + Math.floor(rng() * 5),
        extStats,
      });
    }
  }

  // Guarantee a memorable 19-day streak in September-October.
  for (let offset = 0; offset < 19; offset += 1) {
    const dt = new Date(Date.UTC(year, 8, 22 + offset, 22, 15, 0));
    const isoDate = dt.toISOString();
    const repo = DEMO_REPOS[offset % DEMO_REPOS.length];
    commits.push({
      repo: repo.name,
      hash: (seq++).toString(16).padStart(7, "0"),
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate,
      subject: repo.subjects[offset % repo.subjects.length],
      additions: 48 + offset * 4,
      deletions: 18 + offset * 2,
      filesChanged: 2 + (offset % 3),
      extStats: {
        [repo.exts[0] === ".test.ts" ? ".ts" : repo.exts[0]]: { added: 48 + offset * 4, deleted: 18 + offset * 2, touches: 2 },
      },
    });
  }

  const tags = [
    { repo: "tempo-cli", name: "v1.4.0", isoDate: `${year}-02-18T21:40:00Z`, subject: "Streaming tables and watch mode" },
    { repo: "lattice-orm", name: "v0.9.0", isoDate: `${year}-04-27T22:10:00Z`, subject: "Lateral joins and rollback safety" },
    { repo: "pytrace-lite", name: "v0.5.0", isoDate: `${year}-06-14T23:05:00Z`, subject: "Zero-dependency NDJSON trace export" },
    { repo: "northstar-ui", name: "v2.0.0", isoDate: `${year}-08-09T20:45:00Z`, subject: "Editorial light palette and a11y pass" },
    { repo: "cargo-audit-kit", name: "v1.1.0", isoDate: `${year}-10-14T22:50:00Z`, subject: "Workspace lockfile offline scanning" },
    { repo: "pulse-router", name: "v1.3.2", isoDate: `${year}-11-29T21:20:00Z`, subject: "Weighted canary splits and TLS drain" },
  ];

  return analyzeCommits({
    commits,
    tags,
    year,
    timezone,
    anonymize,
    title: title || `Git Wrapped ${year}`,
    handle,
    authorScope: "Synthetic showcase · Alex Rivera",
    sourceMode: "demo",
    generatedAt: `${year}-12-19T12:00:00.000Z`,
  });
}
