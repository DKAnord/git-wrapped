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

const CURRENT_YEAR_TARGETS = [42, 49, 64, 58, 72, 66, 48, 53, 79, 86, 68, 57];
const PREV_YEAR_TARGETS = [31, 36, 46, 42, 52, 48, 35, 39, 57, 62, 49, 43];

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
  // Distinct late-evening builder signature (~42% in 21:00-03:59).
  if (r < 0.34) return 21 + Math.floor(rng() * 3);
  if (r < 0.44) return Math.floor(rng() * 2);
  if (r < 0.62) return 9 + Math.floor(rng() * 4);
  if (r < 0.86) return 14 + Math.floor(rng() * 5);
  return 19 + Math.floor(rng() * 2);
}

function pickCommitSize(rng) {
  const r = rng();
  if (r < 0.2) {
    return { additions: 2 + Math.floor(rng() * 5), deletions: 1 + Math.floor(rng() * 3) };
  }
  if (r < 0.56) {
    return { additions: 8 + Math.floor(rng() * 24), deletions: 3 + Math.floor(rng() * 14) };
  }
  if (r < 0.88) {
    return { additions: 38 + Math.floor(rng() * 125), deletions: 14 + Math.floor(rng() * 68) };
  }
  return { additions: 190 + Math.floor(rng() * 230), deletions: 70 + Math.floor(rng() * 150) };
}

function makeFakeHash(seq) {
  return seq.toString(16).padStart(40, "a");
}

function generateYearCommits({ rng, targetYear, monthlyTargets, streakLength, streakStartDay, nextSeq }) {
  const commits = [];
  let seq = nextSeq;

  for (let m = 1; m <= 12; m += 1) {
    const dim = daysInMonth(targetYear, m);
    const count = monthlyTargets[m - 1];
    for (let i = 0; i < count; i += 1) {
      const burstBias = m === 10 && i < 14 ? 14 : 1 + Math.floor(rng() * dim);
      const day = Math.min(dim, burstBias);
      const hour = pickHour(rng);
      const min = Math.floor(rng() * 60);
      const repo = pickWeighted(rng, DEMO_REPOS);
      const subject = repo.subjects[Math.floor(rng() * repo.subjects.length)];
      const { additions, deletions } = pickCommitSize(rng);
      const ext = repo.exts[Math.floor(rng() * repo.exts.length)];
      const secondaryExt = repo.exts[Math.floor(rng() * repo.exts.length)];

      const extStats = {
        [ext]: {
          added: Math.round(additions * 0.72),
          deleted: Math.round(deletions * 0.7),
          touches: 1 + Math.floor(rng() * 3),
        },
      };
      if (secondaryExt !== ext) {
        extStats[secondaryExt] = {
          added: Math.round(additions * 0.28),
          deleted: Math.round(deletions * 0.3),
          touches: 1,
        };
      }

      const fullHash = makeFakeHash(seq++);
      commits.push({
        repo: repo.name,
        fullHash,
        hash: fullHash.slice(0, 12),
        authorName: "Alex Rivera",
        authorEmail: "alex@example.invalid",
        isoDate: `${targetYear}-${pad2(m)}-${pad2(day)}T${pad2(hour)}:${pad2(min)}:00Z`,
        subject,
        additions,
        deletions,
        filesChanged: 1 + Math.floor(rng() * 5),
        extStats,
      });
    }
  }

  for (let offset = 0; offset < streakLength; offset += 1) {
    const dt = new Date(Date.UTC(targetYear, 8, streakStartDay + offset, 22, 15, 0));
    const repo = DEMO_REPOS[offset % DEMO_REPOS.length];
    const additions = 48 + offset * 4;
    const deletions = 18 + offset * 2;
    const fullHash = makeFakeHash(seq++);
    commits.push({
      repo: repo.name,
      fullHash,
      hash: fullHash.slice(0, 12),
      authorName: "Alex Rivera",
      authorEmail: "alex@example.invalid",
      isoDate: dt.toISOString(),
      subject: repo.subjects[offset % repo.subjects.length],
      additions,
      deletions,
      filesChanged: 2 + (offset % 3),
      extStats: {
        [repo.exts[0]]: { added: additions, deleted: deletions, touches: 2 },
      },
    });
  }

  return { commits, nextSeq: seq };
}

export function buildDemoReport({
  year = 2026,
  anonymize = false,
  title = "",
  handle = "@alex-builds",
  timezone = "UTC",
} = {}) {
  const rng = mulberry32(20260419);

  const prev = generateYearCommits({
    rng,
    targetYear: year - 1,
    monthlyTargets: PREV_YEAR_TARGETS,
    streakLength: 14,
    streakStartDay: 10,
    nextSeq: 1,
  });
  const curr = generateYearCommits({
    rng,
    targetYear: year,
    monthlyTargets: CURRENT_YEAR_TARGETS,
    streakLength: 19,
    streakStartDay: 22,
    nextSeq: prev.nextSeq,
  });

  const tags = [
    { repo: "tempo-cli", name: "v1.0.0", isoDate: `${year - 1}-05-12T20:10:00Z`, subject: "Previous year milestone" },
    { repo: "pulse-router", name: "v1.0.0", isoDate: `${year - 1}-11-04T21:00:00Z`, subject: "Initial router release" },
    { repo: "tempo-cli", name: "v1.4.0", isoDate: `${year}-02-18T21:40:00Z`, subject: "Streaming tables and watch mode" },
    { repo: "lattice-orm", name: "v0.9.0", isoDate: `${year}-04-27T22:10:00Z`, subject: "Lateral joins and rollback safety" },
    { repo: "pytrace-lite", name: "v0.5.0", isoDate: `${year}-06-14T23:05:00Z`, subject: "Zero-dependency NDJSON trace export" },
    { repo: "northstar-ui", name: "v2.0.0", isoDate: `${year}-08-09T20:45:00Z`, subject: "Editorial light palette and a11y pass" },
    { repo: "cargo-audit-kit", name: "v1.1.0", isoDate: `${year}-10-14T22:50:00Z`, subject: "Workspace lockfile offline scanning" },
    { repo: "pulse-router", name: "v1.3.2", isoDate: `${year}-11-29T21:20:00Z`, subject: "Weighted canary splits and TLS drain" },
  ];

  return analyzeCommits({
    commits: [...prev.commits, ...curr.commits],
    tags,
    year,
    compareYear: year - 1,
    timezone,
    anonymize,
    title: title || `Git Wrapped ${year}`,
    handle,
    authorScope: "Synthetic showcase · Alex Rivera",
    sourceMode: "demo",
    generatedAt: `${year}-12-19T12:00:00.000Z`,
  });
}
