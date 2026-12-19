import { classifyArchetype } from "./archetype.mjs";
import { createRepoAnonymizer, sanitizeHandle, sanitizeRepoName, sanitizeReport, sanitizeString } from "./sanitizer.mjs";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_INDEX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

const EXT_LANG = {
  ".ts": { name: "TypeScript", color: "#5f9ea0" }, ".tsx": { name: "TypeScript", color: "#5f9ea0" },
  ".mts": { name: "TypeScript", color: "#5f9ea0" }, ".cts": { name: "TypeScript", color: "#5f9ea0" },
  ".js": { name: "JavaScript", color: "#dca95d" }, ".mjs": { name: "JavaScript", color: "#dca95d" },
  ".cjs": { name: "JavaScript", color: "#dca95d" }, ".jsx": { name: "JavaScript", color: "#dca95d" },
  ".py": { name: "Python", color: "#45bc8d" }, ".rs": { name: "Rust", color: "#d48263" },
  ".go": { name: "Go", color: "#67b7dc" }, ".css": { name: "CSS", color: "#b688d6" },
  ".scss": { name: "CSS", color: "#b688d6" }, ".html": { name: "HTML", color: "#e07a5f" },
  ".htm": { name: "HTML", color: "#e07a5f" }, ".md": { name: "Markdown", color: "#a4a196" },
  ".mdx": { name: "Markdown", color: "#a4a196" }, ".json": { name: "Config", color: "#8c897f" },
  ".yaml": { name: "Config", color: "#8c897f" }, ".yml": { name: "Config", color: "#8c897f" },
  ".toml": { name: "Config", color: "#8c897f" }, ".sh": { name: "Shell", color: "#7ec699" },
  ".bash": { name: "Shell", color: "#7ec699" }, ".zsh": { name: "Shell", color: "#7ec699" },
  ".sql": { name: "SQL", color: "#d9b46e" }, ".java": { name: "Java", color: "#cb7b57" },
  ".kt": { name: "Kotlin", color: "#9c89d8" }, ".swift": { name: "Swift", color: "#e38c67" },
  ".c": { name: "C/C++", color: "#7fa6c9" }, ".h": { name: "C/C++", color: "#7fa6c9" },
  ".cpp": { name: "C/C++", color: "#7fa6c9" }, ".hpp": { name: "C/C++", color: "#7fa6c9" },
  ".vue": { name: "Vue", color: "#41b883" }, ".svelte": { name: "Svelte", color: "#e26a4b" },
  ".dockerfile": { name: "Docker", color: "#5899c4" }, ".makefile": { name: "Shell", color: "#7ec699" },
};

const WORK_TYPES = [
  { key: "feat", label: "Features", color: "#dca95d" },
  { key: "fix", label: "Fixes", color: "#d48263" },
  { key: "refactor", label: "Refactors", color: "#45bc8d" },
  { key: "test", label: "Tests", color: "#67b7dc" },
  { key: "docs", label: "Docs", color: "#a4a196" },
  { key: "chore", label: "Chores", color: "#6f7772" },
];

const formatterCache = new Map();
function getTzFormatter(timeZone) {
  if (!formatterCache.has(timeZone)) {
    formatterCache.set(
      timeZone,
      new Intl.DateTimeFormat("en-US", {
        timeZone, year: "numeric", month: "2-digit", day: "2-digit",
        weekday: "short", hour: "2-digit", hourCycle: "h23",
      })
    );
  }
  return formatterCache.get(timeZone);
}

export function resolveTimezone(tz) {
  const candidate = tz || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    throw new Error(`Invalid IANA timezone: "${candidate}"`);
  }
}

function toLocalParts(isoDate, timeZone) {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return null;
  const parts = getTzFormatter(timeZone).formatToParts(date);
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  const rawHour = Number.parseInt(map.hour, 10);
  const hour = rawHour === 24 ? 0 : rawHour;
  return {
    year: Number.parseInt(map.year, 10),
    month: Number.parseInt(map.month, 10),
    day: Number.parseInt(map.day, 10),
    dateKey: `${map.year}-${map.month}-${map.day}`,
    weekday: WEEKDAY_INDEX[map.weekday] ?? 0,
    hour: Number.isFinite(hour) ? hour : 0,
  };
}

function classifyWorkType(subject) {
  const s = String(subject || "").trim().toLowerCase();
  const conv = s.match(/^(feat|fix|refactor|perf|test|docs|chore|ci|build|style|revert)(?:\([^)]+\))?!?:\s*/);
  if (conv) {
    const p = conv[1];
    if (p === "feat") return "feat";
    if (p === "fix" || p === "revert") return "fix";
    if (p === "refactor" || p === "perf" || p === "style") return "refactor";
    if (p === "test") return "test";
    if (p === "docs") return "docs";
    return "chore";
  }
  if (/\b(add|implement|introduce|launch|ship|build|create)\b/.test(s)) return "feat";
  if (/\b(fix|bug|patch|resolve|repair|crash|hotfix|error)\b/.test(s)) return "fix";
  if (/\b(refactor|clean|simplify|extract|rename|migrate|dedupe|modularize)\b/.test(s)) return "refactor";
  if (/\b(test|spec|assert|coverage|vitest|pytest|jest)\b/.test(s)) return "test";
  if (/\b(doc|readme|changelog|guide|comment|typo)\b/.test(s)) return "docs";
  return "chore";
}

function computeStreaks(sortedDateKeys) {
  if (sortedDateKeys.length === 0) {
    return { longest: 0, longestStart: null, longestEnd: null, current: 0, currentStart: null, currentEnd: null, activeDays: 0, longestGapDays: 0 };
  }
  const toDayNum = (k) => Math.floor(Date.parse(`${k}T00:00:00Z`) / 86400000);
  const nums = sortedDateKeys.map(toDayNum);

  let longest = 1;
  let longestStart = sortedDateKeys[0];
  let longestEnd = sortedDateKeys[0];
  let run = 1;
  let runStart = sortedDateKeys[0];
  let longestGapDays = 0;

  for (let i = 1; i < nums.length; i += 1) {
    const diff = nums[i] - nums[i - 1];
    if (diff === 1) {
      run += 1;
      if (run > longest) { longest = run; longestStart = runStart; longestEnd = sortedDateKeys[i]; }
    } else {
      if (diff - 1 > longestGapDays) longestGapDays = diff - 1;
      run = 1;
      runStart = sortedDateKeys[i];
    }
  }
  const lastIdx = sortedDateKeys.length - 1;
  let current = 1;
  let curStartIdx = lastIdx;
  for (let i = lastIdx - 1; i >= 0 && nums[i + 1] - nums[i] === 1; i -= 1) {
    current += 1;
    curStartIdx = i;
  }
  return {
    longest, longestStart, longestEnd, current,
    currentStart: sortedDateKeys[curStartIdx], currentEnd: sortedDateKeys[lastIdx],
    activeDays: sortedDateKeys.length, longestGapDays,
  };
}

function buildRepoNameMap(commits, tags, anonymize) {
  const names = [...new Set([...commits.map((c) => c.repo), ...tags.map((t) => t.repo)])];
  if (anonymize) {
    const anonymizer = createRepoAnonymizer(names);
    return (raw) => anonymizer.mapName(raw);
  }
  return (raw) => sanitizeRepoName(raw);
}

export function analyzeCommits({
  commits = [], tags = [], year = 2026, timezone = "UTC", anonymize = false,
  title = "", handle = "@builder", authorScope = "default", sourceMode = "local",
  generatedAt = new Date().toISOString(),
} = {}) {
  const tz = resolveTimezone(timezone);
  const mapRepo = buildRepoNameMap(commits, tags, anonymize);

  const monthly = MONTHS.map((label, i) => ({ month: i + 1, label, commits: 0, additions: 0, deletions: 0, _days: new Set() }));
  const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
  const calendar = {};
  const dayDetails = new Map();
  const repoStats = new Map();
  const langMap = new Map();
  const workCounts = Object.fromEntries(WORK_TYPES.map((w) => [w.key, 0]));

  let additions = 0;
  let deletions = 0;
  let filesChanged = 0;
  let validCommits = 0;

  const ensureRepo = (displayName) => {
    if (!repoStats.has(displayName)) {
      repoStats.set(displayName, {
        name: displayName, commits: 0, additions: 0, deletions: 0,
        _days: new Set(), _langs: new Map(), releaseTags: 0, monthly: Array(12).fill(0),
      });
    }
    return repoStats.get(displayName);
  };

  for (const commit of commits) {
    const local = toLocalParts(commit.isoDate, tz);
    if (!local || local.year !== year) continue;

    validCommits += 1;
    const repoName = mapRepo(commit.repo);
    const repo = ensureRepo(repoName);
    const add = Number(commit.additions) || 0;
    const del = Number(commit.deletions) || 0;
    const files = Number(commit.filesChanged) || 0;

    additions += add; deletions += del; filesChanged += files;

    const m = monthly[local.month - 1];
    m.commits += 1; m.additions += add; m.deletions += del; m._days.add(local.dateKey);
    heatmap[local.weekday][local.hour] += 1;
    calendar[local.dateKey] = (calendar[local.dateKey] || 0) + 1;

    if (!dayDetails.has(local.dateKey)) {
      dayDetails.set(local.dateKey, { date: local.dateKey, commits: 0, additions: 0, deletions: 0, _repos: new Set(), highlight: "" });
    }
    const d = dayDetails.get(local.dateKey);
    d.commits += 1; d.additions += add; d.deletions += del; d._repos.add(repoName);
    const cleanSubject = sanitizeString(commit.subject || "");
    if (!d.highlight && cleanSubject) d.highlight = cleanSubject.slice(0, 96);

    repo.commits += 1; repo.additions += add; repo.deletions += del;
    repo._days.add(local.dateKey); repo.monthly[local.month - 1] += 1;

    workCounts[classifyWorkType(cleanSubject)] += 1;

    for (const [ext, info] of Object.entries(commit.extStats || {})) {
      const lang = EXT_LANG[ext.toLowerCase()];
      if (!lang) continue;
      const lines = (Number(info.added) || 0) + (Number(info.deleted) || 0);
      const touches = Number(info.touches) || 0;
      const prev = langMap.get(lang.name) || { name: lang.name, color: lang.color, lines: 0, touches: 0 };
      prev.lines += lines; prev.touches += touches;
      langMap.set(lang.name, prev);
      repo._langs.set(lang.name, (repo._langs.get(lang.name) || 0) + (lines || touches));
    }
  }

  const yearTags = [];
  for (const tag of tags) {
    const local = toLocalParts(tag.isoDate, tz);
    if (!local || local.year !== year) continue;
    const repoName = mapRepo(tag.repo);
    const repo = ensureRepo(repoName);
    repo.releaseTags += 1;
    yearTags.push({
      type: "tag", date: local.dateKey, repo: repoName,
      title: sanitizeString(tag.name),
      detail: sanitizeString(tag.subject || `Tagged ${tag.name}`),
    });
  }
  yearTags.sort((a, b) => a.date.localeCompare(b.date));

  const sortedDays = Object.keys(calendar).sort();
  const streaks = computeStreaks(sortedDays);

  const hourTotals = Array(24).fill(0);
  const dayTotals = Array(7).fill(0);
  let maxCell = 0;
  for (let wd = 0; wd < 7; wd += 1) {
    for (let hr = 0; hr < 24; hr += 1) {
      const v = heatmap[wd][hr];
      hourTotals[hr] += v; dayTotals[wd] += v;
      if (v > maxCell) maxCell = v;
    }
  }
  const peakHour = hourTotals.indexOf(Math.max(...hourTotals));
  const peakWeekday = WEEKDAYS[dayTotals.indexOf(Math.max(...dayTotals))] || "Mon";

  const langArr = [...langMap.values()].sort((a, b) => (b.lines - a.lines) || (b.touches - a.touches));
  const useLines = langArr.some((l) => l.lines > 0);
  const langTotal = langArr.reduce((sum, l) => sum + (useLines ? l.lines : l.touches), 0) || 1;
  const topLangs = langArr.slice(0, 7).map((l) => {
    const score = useLines ? l.lines : l.touches;
    return { name: l.name, color: l.color, lines: l.lines, touches: l.touches, sharePct: Math.round((score / langTotal) * 1000) / 10 };
  });
  const restScore = langArr.slice(7).reduce((sum, l) => sum + (useLines ? l.lines : l.touches), 0);
  if (restScore > 0) {
    topLangs.push({
      name: "Other", color: "#6f7772",
      lines: langArr.slice(7).reduce((sum, l) => sum + l.lines, 0),
      touches: langArr.slice(7).reduce((sum, l) => sum + l.touches, 0),
      sharePct: Math.round((restScore / langTotal) * 1000) / 10,
    });
  }

  const wtTotal = validCommits || 1;
  const workTypes = WORK_TYPES.map((w) => ({
    key: w.key, label: w.label, color: w.color,
    count: workCounts[w.key], pct: Math.round((workCounts[w.key] / wtTotal) * 1000) / 10,
  }));

  const repos = [...repoStats.values()]
    .filter((r) => r.commits > 0 || r.releaseTags > 0)
    .sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name))
    .map((r) => {
      const topLang = [...r._langs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "Mixed";
      return {
        name: r.name, commits: r.commits, sharePct: validCommits ? Math.round((r.commits / validCommits) * 1000) / 10 : 0,
        additions: r.additions, deletions: r.deletions, activeDays: r._days.size,
        topLanguage: topLang, releaseTags: r.releaseTags, monthly: r.monthly,
      };
    });

  const biggestDays = [...dayDetails.values()]
    .sort((a, b) => b.commits - a.commits || (b.additions + b.deletions) - (a.additions + a.deletions))
    .slice(0, 5)
    .map((d) => ({ date: d.date, commits: d.commits, additions: d.additions, deletions: d.deletions, repos: [...d._repos].sort(), highlight: d.highlight }));

  const burstMilestones = biggestDays.slice(0, 3).map((d) => ({
    type: "burst", date: d.date, repo: d.repos[0] || "Multiple repos",
    title: `${d.commits}-commit peak day`, detail: d.highlight || `Shipped across ${d.repos.length} repos`,
  }));
  const milestones = [...yearTags, ...burstMilestones].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10);

  const monthlyOut = monthly.map(({ _days, ...rest }) => ({ ...rest, activeDays: _days.size }));
  const totals = {
    commits: validCommits, activeDays: sortedDays.length, repos: repos.length,
    additions, deletions, netLines: additions - deletions, netFilesChanged: filesChanged,
    releaseTags: yearTags.length,
    avgCommitsPerActiveDay: sortedDays.length ? Math.round((validCommits / sortedDays.length) * 10) / 10 : 0,
    peakHour: String(peakHour >= 0 ? peakHour : 0).padStart(2, "0"),
    peakWeekday,
  };
  const archetype = classifyArchetype({ heatmap, languages: topLangs, workTypes, streaks, totals, monthly: monthlyOut });

  return sanitizeReport({
    meta: {
      schemaVersion: "1.0.0", generatedAt, year,
      title: sanitizeString(title || `Git Wrapped ${year}`),
      handle: sanitizeHandle(handle), authorScope: sanitizeString(authorScope),
      timezone: tz, anonymized: Boolean(anonymize), sourceMode, repoCount: repos.length,
    },
    totals, monthly: monthlyOut, heatmap, heatmapMax: maxCell, calendar,
    streaks, languages: topLangs, workTypes, repos, biggestDays, milestones, archetype,
  });
}
