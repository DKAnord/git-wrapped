import { classifyArchetype } from "./archetype.mjs";
import {
  COMMIT_SIZE_DEFS,
  MONTHS,
  WEEKDAYS,
  WORK_TYPES,
  accumulateLanguages,
  buildCalendarOutputs,
  computeCommitSizes,
  computeContributors,
  computeLanguages,
  computeMedian,
  computeStreaks,
  computeTopScopes,
  computeYoy,
  dedupeCommits,
  finalizeMonthly,
  finalizeRepos,
  parseConventionalCommit,
  pct1,
  resolveTimezone,
  round1,
  toLocalParts,
} from "./metrics.mjs";
import {
  createRepoAnonymizer,
  sanitizeHandle,
  sanitizeRepoName,
  sanitizeReport,
  sanitizeString,
} from "./sanitizer.mjs";

export { resolveTimezone };

function buildRepoNameMap(targetCommits, targetTags, anonymize, includeEmptyTagRepos) {
  const names = [
    ...targetCommits.map((c) => c.repo),
    ...(includeEmptyTagRepos ? targetTags.map((t) => t.repo) : []),
  ];
  const uniqueNames = [...new Set(names)];
  if (anonymize) {
    const anonymizer = createRepoAnonymizer(uniqueNames);
    return (raw) => anonymizer.mapName(raw);
  }
  return (raw) => sanitizeRepoName(raw);
}

const emptyWorkCounts = () => Object.fromEntries(WORK_TYPES.map((w) => [w.key, 0]));

function ensureRepo(repoStats, displayName) {
  if (!repoStats.has(displayName)) {
    repoStats.set(displayName, {
      name: displayName, commits: 0, additions: 0, deletions: 0,
      _days: new Set(), _langs: new Map(), _highlights: new Map(),
      workTypes: emptyWorkCounts(), firstCommitDate: null, lastCommitDate: null,
      releaseTags: 0, tags: [], monthly: Array(12).fill(0),
    });
  }
  return repoStats.get(displayName);
}

function recordHighlight(map, subject, score) {
  if (!subject) return;
  const trimmed = subject.slice(0, 96);
  const prev = map.get(trimmed);
  if (prev === undefined || score > prev) map.set(trimmed, score);
}

function computeRhythmTotals(heatmap) {
  const hourTotals = Array(24).fill(0);
  const weekdayTotals = Array(7).fill(0);
  let maxCell = 0;
  for (let wd = 0; wd < 7; wd += 1) {
    for (let hr = 0; hr < 24; hr += 1) {
      const v = heatmap[wd][hr];
      hourTotals[hr] += v;
      weekdayTotals[wd] += v;
      if (v > maxCell) maxCell = v;
    }
  }
  return {
    hourTotals,
    weekdayTotals,
    maxCell,
    peakHourIdx: hourTotals.indexOf(Math.max(...hourTotals)),
    peakWeekday: WEEKDAYS[weekdayTotals.indexOf(Math.max(...weekdayTotals))] || "Mon",
  };
}

export function analyzeCommits({
  commits = [],
  tags = [],
  year = 2026,
  compareYear = undefined,
  timezone = "UTC",
  anonymize = false,
  title = "",
  handle = "@builder",
  authorScope = "default",
  sourceMode = "local",
  warnings = [],
  includeEmptyTagRepos = false,
  generatedAt = new Date().toISOString(),
} = {}) {
  const tz = resolveTimezone(timezone);
  const resolvedCompareYear = compareYear === undefined ? year - 1 : compareYear;
  const dedupedCommits = dedupeCommits(commits);

  const targetCommits = [];
  const prevBucket = {
    commits: 0, additions: 0, deletions: 0,
    days: new Set(), repos: new Set(), monthly: Array(12).fill(0),
  };

  for (const commit of dedupedCommits) {
    const local = toLocalParts(commit.isoDate, tz);
    if (!local) continue;
    if (local.year === year) {
      targetCommits.push({ commit, local });
    } else if (resolvedCompareYear !== null && local.year === resolvedCompareYear) {
      prevBucket.commits += 1;
      prevBucket.additions += Number(commit.additions) || 0;
      prevBucket.deletions += Number(commit.deletions) || 0;
      prevBucket.days.add(local.dateKey);
      prevBucket.repos.add(String(commit.repo || ""));
      prevBucket.monthly[local.month - 1] += 1;
    }
  }

  const parsedTargetTags = [];
  for (const tag of tags) {
    const local = toLocalParts(tag.isoDate, tz);
    if (local && local.year === year) parsedTargetTags.push({ tag, local });
  }

  const mapRepo = buildRepoNameMap(
    targetCommits.map((item) => item.commit),
    parsedTargetTags.map((item) => item.tag),
    anonymize,
    includeEmptyTagRepos
  );

  const monthly = MONTHS.map((label, i) => ({
    month: i + 1, label, commits: 0, additions: 0, deletions: 0,
    _days: new Set(), _repoCounts: new Map(), _highlight: "", _highlightScore: -1,
  }));
  const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
  const calendar = {};
  const dayDetails = new Map();
  const repoStats = new Map();
  const langMap = new Map();
  const workCounts = emptyWorkCounts();
  const sizeCounts = Object.fromEntries(COMMIT_SIZE_DEFS.map((d) => [d.key, 0]));
  const scopeMap = new Map();
  const authorMap = new Map();
  const commitLineTotals = [];

  let additions = 0;
  let deletions = 0;
  let filesChanged = 0;
  let weekendCommits = 0;
  let lateNightCommits = 0;
  let atomicCommits = 0;
  let conventionalCommits = 0;

  for (const { commit, local } of targetCommits) {
    const repoName = mapRepo(commit.repo);
    const repo = ensureRepo(repoStats, repoName);
    const add = Number(commit.additions) || 0;
    const del = Number(commit.deletions) || 0;
    const linesTotal = add + del;
    const cleanSubject = sanitizeString(commit.subject || "");
    const conv = parseConventionalCommit(cleanSubject);

    additions += add;
    deletions += del;
    filesChanged += Number(commit.filesChanged) || 0;
    commitLineTotals.push(linesTotal);
    if (local.weekday === 5 || local.weekday === 6) weekendCommits += 1;
    if (local.hour >= 21 || local.hour <= 3) lateNightCommits += 1;
    if (linesTotal <= 50) atomicCommits += 1;
    if (conv.conventional) conventionalCommits += 1;

    const sizeDef = COMMIT_SIZE_DEFS.find((d) => d.match(linesTotal)) || COMMIT_SIZE_DEFS[0];
    sizeCounts[sizeDef.key] += 1;
    workCounts[conv.workType] += 1;
    if (conv.scope) scopeMap.set(conv.scope, (scopeMap.get(conv.scope) || 0) + 1);

    const m = monthly[local.month - 1];
    m.commits += 1;
    m.additions += add;
    m.deletions += del;
    m._days.add(local.dateKey);
    m._repoCounts.set(repoName, (m._repoCounts.get(repoName) || 0) + 1);
    if (cleanSubject && linesTotal > m._highlightScore) {
      m._highlight = cleanSubject.slice(0, 96);
      m._highlightScore = linesTotal;
    }

    heatmap[local.weekday][local.hour] += 1;
    calendar[local.dateKey] = (calendar[local.dateKey] || 0) + 1;

    if (!dayDetails.has(local.dateKey)) {
      dayDetails.set(local.dateKey, {
        date: local.dateKey, commits: 0, additions: 0, deletions: 0, _repos: new Set(), highlight: "",
      });
    }
    const day = dayDetails.get(local.dateKey);
    day.commits += 1;
    day.additions += add;
    day.deletions += del;
    day._repos.add(repoName);
    if (!day.highlight && cleanSubject) day.highlight = cleanSubject.slice(0, 96);

    repo.commits += 1;
    repo.additions += add;
    repo.deletions += del;
    repo._days.add(local.dateKey);
    repo.monthly[local.month - 1] += 1;
    repo.workTypes[conv.workType] += 1;
    if (!repo.firstCommitDate || local.dateKey < repo.firstCommitDate) repo.firstCommitDate = local.dateKey;
    if (!repo.lastCommitDate || local.dateKey > repo.lastCommitDate) repo.lastCommitDate = local.dateKey;
    recordHighlight(repo._highlights, cleanSubject, linesTotal);

    const authorClean = sanitizeString(String(commit.authorName || "").trim());
    if (authorClean && !authorClean.includes("[redacted-email]")) {
      const aKey = authorClean.toLowerCase();
      if (!authorMap.has(aKey)) {
        authorMap.set(aKey, { name: authorClean, commits: 0, days: new Set(), repos: new Map() });
      }
      const author = authorMap.get(aKey);
      author.commits += 1;
      author.days.add(local.dateKey);
      author.repos.set(repoName, (author.repos.get(repoName) || 0) + 1);
    }

    accumulateLanguages(commit.extStats, langMap, repo._langs);
  }

  const validCommits = targetCommits.length;
  const yearTags = [];
  for (const { tag, local } of parsedTargetTags) {
    const repoName = mapRepo(tag.repo);
    const existingRepo = repoStats.get(repoName);
    if (!includeEmptyTagRepos && (!existingRepo || existingRepo.commits === 0)) continue;
    const repo = existingRepo || ensureRepo(repoStats, repoName);
    const tagEntry = {
      name: sanitizeString(tag.name),
      date: local.dateKey,
      detail: sanitizeString(tag.subject || `Tagged ${tag.name}`),
    };
    repo.releaseTags += 1;
    repo.tags.push(tagEntry);
    yearTags.push({ type: "tag", date: local.dateKey, repo: repoName, title: tagEntry.name, detail: tagEntry.detail });
  }
  yearTags.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

  const sortedDays = Object.keys(calendar).sort();
  const baseStreaks = computeStreaks(sortedDays);
  const { hourTotals, weekdayTotals, maxCell, peakHourIdx, peakWeekday } = computeRhythmTotals(heatmap);
  const streaks = { ...baseStreaks, weekdayTotals, hourTotals };
  const { calendarSorted, calendarDetails } = buildCalendarOutputs(sortedDays, calendar, dayDetails);

  const languages = computeLanguages(langMap);
  const workTypes = WORK_TYPES.map((w) => ({
    key: w.key, label: w.label, color: w.color,
    count: workCounts[w.key], pct: pct1(workCounts[w.key], validCommits),
  }));
  const commitSizes = computeCommitSizes(sizeCounts, validCommits);
  const topScopes = computeTopScopes(scopeMap, validCommits);
  const contributors = computeContributors(authorMap, validCommits);
  const repos = finalizeRepos(repoStats, validCommits);

  const biggestDays = [...dayDetails.values()]
    .sort((a, b) => b.commits - a.commits || (b.additions + b.deletions) - (a.additions + a.deletions))
    .slice(0, 5)
    .map((d) => ({
      date: d.date, commits: d.commits, additions: d.additions, deletions: d.deletions,
      repos: [...d._repos].sort(), highlight: d.highlight,
    }));

  const burstMilestones = biggestDays.slice(0, 3).map((d) => ({
    type: "burst", date: d.date, repo: d.repos[0] || "Multiple repos",
    title: `${d.commits}-commit peak day`, detail: d.highlight || `Shipped across ${d.repos.length} repos`,
  }));
  const milestones = [...yearTags, ...burstMilestones].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12);
  const monthlyOut = finalizeMonthly(monthly);

  const totals = {
    commits: validCommits, activeDays: sortedDays.length, repos: repos.length,
    additions, deletions, netLines: additions - deletions, netFilesChanged: filesChanged,
    releaseTags: yearTags.length,
    avgCommitsPerActiveDay: sortedDays.length ? round1(validCommits / sortedDays.length) : 0,
    peakHour: String(peakHourIdx >= 0 ? peakHourIdx : 0).padStart(2, "0"),
    peakWeekday,
    weekendPct: pct1(weekendCommits, validCommits),
    lateNightPct: pct1(lateNightCommits, validCommits),
    medianCommitLines: computeMedian(commitLineTotals),
    atomicCommitPct: pct1(atomicCommits, validCommits),
    conventionalPct: pct1(conventionalCommits, validCommits),
  };

  const yoy = computeYoy(resolvedCompareYear, prevBucket, totals, streaks);
  const archetype = classifyArchetype({ heatmap, languages, workTypes, streaks, totals, monthly: monthlyOut });
  const cleanWarnings = [...new Set((Array.isArray(warnings) ? warnings : []).map((w) => sanitizeString(String(w))).filter(Boolean))].slice(0, 20);

  return sanitizeReport({
    meta: {
      schemaVersion: "2.0.0", generatedAt, year, compareYear: resolvedCompareYear,
      title: sanitizeString(title || `Git Wrapped ${year}`), handle: sanitizeHandle(handle),
      authorScope: sanitizeString(authorScope), timezone: tz, anonymized: Boolean(anonymize),
      sourceMode, repoCount: repos.length, warnings: cleanWarnings,
    },
    totals, yoy, monthly: monthlyOut, heatmap, heatmapMax: maxCell,
    calendar: calendarSorted, calendarDetails, streaks, languages, workTypes,
    commitSizes, topScopes, repos, contributors, biggestDays, milestones, archetype,
  });
}
