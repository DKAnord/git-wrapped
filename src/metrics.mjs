import { sanitizeString } from "./sanitizer.mjs";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const WEEKDAY_INDEX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

export const EXT_LANG = {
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
  ".astro": { name: "Astro", color: "#ff7d45" }, ".zig": { name: "Zig", color: "#f7a41d" },
  ".rb": { name: "Ruby", color: "#cc5d5d" }, ".php": { name: "PHP", color: "#8892bf" },
  ".dart": { name: "Dart", color: "#4fb4e6" }, ".ex": { name: "Elixir", color: "#9b72cf" },
  ".exs": { name: "Elixir", color: "#9b72cf" }, ".lua": { name: "Lua", color: "#5c8fd6" },
  ".r": { name: "R", color: "#4f8cc9" }, ".jl": { name: "Julia", color: "#9558b2" },
  ".tf": { name: "Terraform", color: "#844fba" }, ".hcl": { name: "Terraform", color: "#844fba" },
  ".nix": { name: "Nix", color: "#7ebae4" }, ".prisma": { name: "Prisma", color: "#5a67d8" },
  ".graphql": { name: "GraphQL", color: "#d9659e" }, ".gql": { name: "GraphQL", color: "#d9659e" },
  ".proto": { name: "Protobuf", color: "#5da5a5" }, ".ps1": { name: "PowerShell", color: "#5391fe" },
  ".bat": { name: "Batch", color: "#89a087" },
  ".dockerfile": { name: "Docker", color: "#5899c4" }, ".makefile": { name: "Shell", color: "#7ec699" },
};

export const WORK_TYPES = [
  { key: "feat", label: "Features", color: "#dca95d" },
  { key: "fix", label: "Fixes", color: "#d48263" },
  { key: "refactor", label: "Refactors", color: "#45bc8d" },
  { key: "test", label: "Tests", color: "#67b7dc" },
  { key: "docs", label: "Docs", color: "#a4a196" },
  { key: "chore", label: "Chores", color: "#6f7772" },
];

export const COMMIT_SIZE_DEFS = [
  { key: "micro", label: "Micro", rangeLabel: "<=10L", match: (n) => n <= 10 },
  { key: "focused", label: "Focused", rangeLabel: "11-50L", match: (n) => n >= 11 && n <= 50 },
  { key: "substantial", label: "Substantial", rangeLabel: "51-250L", match: (n) => n >= 51 && n <= 250 },
  { key: "mega", label: "Mega", rangeLabel: ">250L", match: (n) => n > 250 },
];

const CONV_RE = /^(feat|fix|refactor|perf|test|docs|chore|ci|build|style|revert)(?:\(([^)]+)\))?!?:\s*/i;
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

export function toLocalParts(isoDate, timeZone) {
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

export function round1(val) {
  return Math.round(val * 10) / 10;
}

export function pct1(part, total) {
  if (!total || total <= 0) return 0;
  return round1((part / total) * 100);
}

export function dedupeCommits(commits) {
  const seen = new Set();
  const out = [];
  for (const commit of commits) {
    if (!commit || typeof commit !== "object") continue;
    const key = String(commit.fullHash || commit.hash || "").trim();
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(commit);
  }
  return out;
}

export function parseConventionalCommit(subject) {
  const trimmed = String(subject || "").trim();
  const conv = trimmed.match(CONV_RE);
  if (!conv) {
    return { conventional: false, workType: classifyFallbackWorkType(trimmed), scope: "" };
  }
  const prefix = conv[1].toLowerCase();
  let workType = "chore";
  if (prefix === "feat") workType = "feat";
  else if (prefix === "fix" || prefix === "revert") workType = "fix";
  else if (prefix === "refactor" || prefix === "perf" || prefix === "style") workType = "refactor";
  else if (prefix === "test") workType = "test";
  else if (prefix === "docs") workType = "docs";

  const rawScope = sanitizeString(String(conv[2] || "").trim().toLowerCase());
  const scope = rawScope && !rawScope.includes("[redacted-") && rawScope.length <= 32 ? rawScope : "";
  return { conventional: true, workType, scope };
}

function classifyFallbackWorkType(subject) {
  const s = subject.toLowerCase();
  if (/\b(add|implement|introduce|launch|ship|build|create)\b/.test(s)) return "feat";
  if (/\b(fix|bug|patch|resolve|repair|crash|hotfix|error)\b/.test(s)) return "fix";
  if (/\b(refactor|clean|simplify|extract|rename|migrate|dedupe|modularize)\b/.test(s)) return "refactor";
  if (/\b(test|spec|assert|coverage|vitest|pytest|jest)\b/.test(s)) return "test";
  if (/\b(doc|readme|changelog|guide|comment|typo)\b/.test(s)) return "docs";
  return "chore";
}

export function computeStreaks(sortedDateKeys) {
  if (sortedDateKeys.length === 0) {
    return {
      longest: 0, longestStart: null, longestEnd: null,
      current: 0, currentStart: null, currentEnd: null,
      activeDays: 0, longestGapDays: 0,
    };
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
      if (run > longest) {
        longest = run;
        longestStart = runStart;
        longestEnd = sortedDateKeys[i];
      }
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
    longest, longestStart, longestEnd,
    current, currentStart: sortedDateKeys[curStartIdx], currentEnd: sortedDateKeys[lastIdx],
    activeDays: sortedDateKeys.length, longestGapDays,
  };
}

export function computeMedian(values) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function computeLanguages(langMap) {
  const langArr = [...langMap.values()].sort((a, b) => (b.lines - a.lines) || (b.touches - a.touches));
  const useLines = langArr.some((l) => l.lines > 0);
  const langTotal = langArr.reduce((sum, l) => sum + (useLines ? l.lines : l.touches), 0) || 1;
  const topLangs = langArr.slice(0, 7).map((l) => ({
    name: l.name, color: l.color, lines: l.lines, touches: l.touches,
    sharePct: pct1(useLines ? l.lines : l.touches, langTotal),
  }));
  const restScore = langArr.slice(7).reduce((sum, l) => sum + (useLines ? l.lines : l.touches), 0);
  if (restScore > 0) {
    topLangs.push({
      name: "Other", color: "#6f7772",
      lines: langArr.slice(7).reduce((sum, l) => sum + l.lines, 0),
      touches: langArr.slice(7).reduce((sum, l) => sum + l.touches, 0),
      sharePct: pct1(restScore, langTotal),
    });
  }
  return topLangs;
}

export function computeCommitSizes(countsByKey, totalCommits) {
  return COMMIT_SIZE_DEFS.map((def) => ({
    key: def.key,
    label: def.label,
    rangeLabel: def.rangeLabel,
    count: countsByKey[def.key] || 0,
    pct: pct1(countsByKey[def.key] || 0, totalCommits),
  }));
}

export function computeTopScopes(scopeMap, totalCommits) {
  return [...scopeMap.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([scope, count]) => ({ scope, count, pct: pct1(count, totalCommits) }));
}

export function computeContributors(authorMap, totalCommits) {
  if (authorMap.size <= 1) return [];
  return [...authorMap.values()]
    .sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map((author) => {
      const topRepo = [...author.repos.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "";
      return {
        name: author.name,
        commits: author.commits,
        sharePct: pct1(author.commits, totalCommits),
        activeDays: author.days.size,
        topRepo,
      };
    });
}

export function computeYoy(prevYear, prevBucket, totals, streaks) {
  if (prevYear === null || !prevBucket || prevBucket.commits <= 0) return null;
  const prevStreaks = computeStreaks([...prevBucket.days].sort());
  const prevActiveDays = prevBucket.days.size;
  const prevRepos = prevBucket.repos.size;
  return {
    prevYear,
    prevCommits: prevBucket.commits,
    commitsDeltaPct: pct1(totals.commits - prevBucket.commits, prevBucket.commits),
    prevActiveDays,
    activeDaysDeltaPct: prevActiveDays > 0 ? pct1(totals.activeDays - prevActiveDays, prevActiveDays) : 0,
    prevRepos,
    reposDelta: totals.repos - prevRepos,
    prevAdditions: prevBucket.additions,
    prevDeletions: prevBucket.deletions,
    prevLongestStreak: prevStreaks.longest,
    streakDelta: streaks.longest - prevStreaks.longest,
    monthlyPrev: prevBucket.monthly,
  };
}

export function buildCalendarOutputs(sortedDays, calendar, dayDetails) {
  const calendarSorted = {};
  const calendarDetails = {};
  for (const key of sortedDays) {
    calendarSorted[key] = calendar[key];
    const d = dayDetails.get(key);
    calendarDetails[key] = {
      commits: d.commits,
      additions: d.additions,
      deletions: d.deletions,
      repos: [...d._repos].sort(),
      highlight: d.highlight,
    };
  }
  return { calendarSorted, calendarDetails };
}

export function finalizeRepos(repoStats, validCommits) {
  return [...repoStats.values()]
    .filter((r) => r.commits > 0)
    .sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name))
    .map((r) => ({
      name: r.name,
      commits: r.commits,
      sharePct: pct1(r.commits, validCommits),
      additions: r.additions,
      deletions: r.deletions,
      activeDays: r._days.size,
      topLanguage: [...r._langs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "Mixed",
      releaseTags: r.releaseTags,
      monthly: r.monthly,
      workTypes: r.workTypes,
      firstCommitDate: r.firstCommitDate,
      lastCommitDate: r.lastCommitDate,
      topHighlights: [...r._highlights.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 4)
        .map(([subject]) => subject),
      tags: r.tags.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)),
    }));
}

export function finalizeMonthly(monthly) {
  return monthly.map(({ _days, _repoCounts, _highlight, _highlightScore, ...rest }) => ({
    ...rest,
    activeDays: _days.size,
    topRepo: [..._repoCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "",
    highlight: _highlight,
  }));
}

export function accumulateLanguages(extStats, langMap, repoLangs) {
  for (const [ext, info] of Object.entries(extStats || {})) {
    const lang = EXT_LANG[ext.toLowerCase()];
    if (!lang) continue;
    const lines = (Number(info.added) || 0) + (Number(info.deleted) || 0);
    const touches = Number(info.touches) || 0;
    const prev = langMap.get(lang.name) || { name: lang.name, color: lang.color, lines: 0, touches: 0 };
    prev.lines += lines;
    prev.touches += touches;
    langMap.set(lang.name, prev);
    repoLangs.set(lang.name, (repoLangs.get(lang.name) || 0) + (lines || touches));
  }
}
