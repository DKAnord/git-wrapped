(function initPasteAnalyzer(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const WD_IDX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  const GREEK = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Omicron", "Pi", "Rho", "Sigma", "Tau", "Upsilon", "Phi", "Chi", "Psi", "Omega"];
  const WORK_TYPES = [
    { key: "feat", label: "Features", color: "#dca95d" }, { key: "fix", label: "Fixes", color: "#d48263" },
    { key: "refactor", label: "Refactors", color: "#45bc8d" }, { key: "test", label: "Tests", color: "#67b7dc" },
    { key: "docs", label: "Docs", color: "#a4a196" }, { key: "chore", label: "Chores", color: "#6f7772" },
  ];
  const ARCHETYPES = [
    { id: "midnight-architect", name: "Midnight Architect", tagline: "Best ideas land when the inbox goes quiet.", color: "#dca95d" },
    { id: "dawn-sprinter", name: "Dawn Sprinter", tagline: "Ships the hardest problem before the first standup.", color: "#ebc27e" },
    { id: "weekend-shipper", name: "Weekend Shipper", tagline: "Deep uninterrupted blocks power your breakthroughs.", color: "#d48263" },
    { id: "refactor-surgeon", name: "Refactor Surgeon", tagline: "Leaves every codebase tighter, clearer, and calmer.", color: "#45bc8d" },
    { id: "polyglot-builder", name: "Polyglot Builder", tagline: "Picks the right runtime and language for every layer.", color: "#64d2a5" },
    { id: "steady-craftsperson", name: "Steady Craftsperson", tagline: "Compounds small disciplined commits all year long.", color: "#8ab4b8" },
  ];
  const EXT_LANG = {
    ".ts": ["TypeScript", "#5f9ea0"], ".tsx": ["TypeScript", "#5f9ea0"], ".mts": ["TypeScript", "#5f9ea0"], ".cts": ["TypeScript", "#5f9ea0"],
    ".js": ["JavaScript", "#dca95d"], ".mjs": ["JavaScript", "#dca95d"], ".cjs": ["JavaScript", "#dca95d"], ".jsx": ["JavaScript", "#dca95d"],
    ".py": ["Python", "#45bc8d"], ".rs": ["Rust", "#d48263"], ".go": ["Go", "#67b7dc"], ".css": ["CSS", "#b688d6"], ".scss": ["CSS", "#b688d6"],
    ".html": ["HTML", "#e07a5f"], ".htm": ["HTML", "#e07a5f"], ".md": ["Markdown", "#a4a196"], ".mdx": ["Markdown", "#a4a196"],
    ".json": ["Config", "#8c897f"], ".yaml": ["Config", "#8c897f"], ".yml": ["Config", "#8c897f"], ".toml": ["Config", "#8c897f"],
    ".sh": ["Shell", "#7ec699"], ".bash": ["Shell", "#7ec699"], ".zsh": ["Shell", "#7ec699"], ".makefile": ["Shell", "#7ec699"],
    ".sql": ["SQL", "#d9b46e"], ".java": ["Java", "#cb7b57"], ".kt": ["Kotlin", "#9c89d8"], ".swift": ["Swift", "#e38c67"],
    ".c": ["C/C++", "#7fa6c9"], ".h": ["C/C++", "#7fa6c9"], ".cpp": ["C/C++", "#7fa6c9"], ".hpp": ["C/C++", "#7fa6c9"],
    ".vue": ["Vue", "#41b883"], ".svelte": ["Svelte", "#e26a4b"], ".dockerfile": ["Docker", "#5899c4"],
    ".astro": ["Astro", "#ff5d01"], ".zig": ["Zig", "#f7a41d"], ".rb": ["Ruby", "#cc342d"], ".php": ["PHP", "#777bb4"],
    ".dart": ["Dart", "#0175c2"], ".ex": ["Elixir", "#6e4a7e"], ".exs": ["Elixir", "#6e4a7e"], ".lua": ["Lua", "#4a6ee0"],
    ".r": ["R", "#276dc3"], ".jl": ["Julia", "#9558b2"], ".tf": ["Terraform", "#7b42bc"], ".hcl": ["Terraform", "#7b42bc"],
    ".nix": ["Nix", "#5277c3"], ".prisma": ["Prisma", "#5a67d8"], ".graphql": ["GraphQL", "#e10098"], ".gql": ["GraphQL", "#e10098"],
    ".proto": ["Protobuf", "#6b8ea8"], ".ps1": ["PowerShell", "#4b8bbe"], ".bat": ["Batch", "#7c8580"],
  };
  const CONV_RE = /^(feat|fix|refactor|perf|test|docs|chore|ci|build|style|revert)(?:\(([^)]+)\))?!?:\s*/i;
  const HASH_RE = /^[0-9a-f]{7,40}$/i;
  const ISO_RE = /^\d{4}-\d{2}-\d{2}/;

  const scrub = (v) => (GW.loader?.sanitizeClientText ? GW.loader.sanitizeClientText(String(v ?? "")) : String(v ?? ""));
  const cleanRepo = (n) => scrub(n || "pasted-repo").replace(/\[redacted-[a-z]+\]/g, "").replace(/[/\\]+/g, "-").replace(/\s+/g, " ").trim() || "pasted-repo";
  const cleanAuthor = (n) => scrub(String(n || "").replace(/<[^>]*>/g, "")).replace(/\[redacted-[a-z]+\]/g, "").replace(/\s+/g, " ").trim().slice(0, 48);
  const clampYear = (y) => { const n = Math.round(Number(y)); return Number.isFinite(n) && n >= 1970 && n <= 2100 ? n : 2026; };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const pctDelta = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : 0);

  function normalizeIsoDate(raw) {
    return String(raw || "")
      .trim()
      .replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)/, "$1T$2")
      .replace(/\s+([+-]\d{2}):?(\d{2})$/, "$1:$2")
      .replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  }

  function getPasteCommand({ os = "posix", scope = "single", year = 2026 } = {}) {
    const y = clampYear(year);
    const fmt = `--no-merges --since="${y - 1}-01-01T00:00:00" --until="${y}-12-31T23:59:59" --pretty=format:">>>%H|%aI|%an|%s" --numstat`;
    if (scope !== "multi") return `git -c core.quotePath=false log ${fmt}`;
    if (os === "powershell") {
      return `Get-ChildItem -Directory | Where-Object { Test-Path (Join-Path $_.FullName '.git') } | ForEach-Object { "===REPO:$($_.Name)==="; git -c core.quotePath=false -C $_.FullName log ${fmt} }`;
    }
    return `for d in */.git; do [ -e "$d" ] || continue; r="\${d%/.git}"; echo "===REPO:$r==="; git -c core.quotePath=false -C "$r" log ${fmt}; done`;
  }

  function resolveExt(rawPath) {
    let p = String(rawPath || "").trim().replace(/\{[^}]*=>\s*([^}]*)\}/g, "$1");
    if (p.includes("=>")) p = p.split("=>").pop().trim();
    p = p.replace(/^"+|"+$/g, "");
    const base = p.split(/[/\\]/).pop().toLowerCase();
    if (base === "dockerfile" || base.startsWith("dockerfile.")) return ".dockerfile";
    if (base === "makefile" || base === "gnumakefile") return ".makefile";
    const dot = base.lastIndexOf(".");
    return dot > 0 ? base.slice(dot) : "";
  }

  function parsePipeHeader(body, repo) {
    const parts = body.split("|");
    if (parts.length < 3 || !HASH_RE.test(parts[0].trim()) || !ISO_RE.test(parts[1].trim())) return null;
    const hasAuthor = parts.length >= 4;
    const fullHash = parts[0].trim().toLowerCase();
    return {
      fullHash, hash: fullHash.slice(0, 12), isoDate: normalizeIsoDate(parts[1]),
      author: hasAuthor ? cleanAuthor(parts[2]) : "",
      subject: scrub(hasAuthor ? parts.slice(3).join("|") : parts.slice(2).join("|")).replace(/\s+/g, " ").trim().slice(0, 160),
      repo, additions: 0, deletions: 0, filesChanged: 0, extStats: {},
    };
  }

  function parseGitLogText(text) {
    const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    const commits = [];
    let repo = "pasted-repo", current = null;
    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (!line.trim()) continue;
      const rm = line.match(/^===REPO:(.+?)===$/);
      if (rm) { repo = cleanRepo(rm[1]); current = null; continue; }
      if (line.startsWith(">>>")) {
        const hdr = parsePipeHeader(line.slice(3), repo);
        if (hdr) { current = hdr; commits.push(current); continue; }
      }
      const sm = current && line.match(/^(\d+|-)(?:\t+|\s{2,})(\d+|-)(?:\t+|\s{2,})(.+)$/);
      if (sm) {
        const added = sm[1] === "-" ? 0 : Number(sm[1]) || 0;
        const deleted = sm[2] === "-" ? 0 : Number(sm[2]) || 0;
        current.additions += added; current.deletions += deleted; current.filesChanged += 1;
        const ext = resolveExt(sm[3]);
        if (ext) {
          const prev = current.extStats[ext] || { added: 0, deleted: 0, touches: 0 };
          prev.added += added; prev.deleted += deleted; prev.touches += 1;
          current.extStats[ext] = prev;
        }
        continue;
      }
      if (line.includes("|")) {
        const hdr = parsePipeHeader(line, repo);
        if (hdr) { current = hdr; commits.push(current); continue; }
      }
      const plain = line.match(/^([0-9a-f]{7,40})\s+(\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+(?:\s*(?:Z|[+-]\d{2}:?\d{2}))?)?)\s+(.+)$/i);
      if (plain) {
        const fullHash = plain[1].toLowerCase();
        current = {
          fullHash, hash: fullHash.slice(0, 12), isoDate: normalizeIsoDate(plain[2]),
          author: "", subject: scrub(plain[3]).replace(/\s+/g, " ").trim().slice(0, 160),
          repo, additions: 0, deletions: 0, filesChanged: 0, extStats: {},
        };
        commits.push(current);
      }
    }
    return commits;
  }

  function makeTzParts(tz) {
    let timeZone = tz || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    try { new Intl.DateTimeFormat("en-US", { timeZone }); } catch { timeZone = "UTC"; }
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", hourCycle: "h23" });
    return {
      timeZone,
      toLocal(iso) {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return null;
        const m = {};
        fmt.formatToParts(d).forEach((p) => { m[p.type] = p.value; });
        const hr = Number.parseInt(m.hour, 10);
        return { year: Number.parseInt(m.year, 10), month: Number.parseInt(m.month, 10), dateKey: `${m.year}-${m.month}-${m.day}`, weekday: WD_IDX[m.weekday] ?? 0, hour: hr === 24 ? 0 : (Number.isFinite(hr) ? hr : 0) };
      },
    };
  }

  function classifyWork(subject) {
    const s = String(subject || "").trim().toLowerCase();
    const conv = s.match(CONV_RE);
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

  function computeStreaks(sortedDays) {
    if (!sortedDays.length) return { longest: 0, longestStart: null, longestEnd: null, current: 0, currentStart: null, currentEnd: null, activeDays: 0, longestGapDays: 0 };
    const nums = sortedDays.map((k) => Math.floor(Date.parse(`${k}T00:00:00Z`) / 86400000));
    let longest = 1, lStart = sortedDays[0], lEnd = sortedDays[0], run = 1, rStart = sortedDays[0], gap = 0;
    for (let i = 1; i < nums.length; i += 1) {
      const diff = nums[i] - nums[i - 1];
      if (diff === 1) { run += 1; if (run > longest) { longest = run; lStart = rStart; lEnd = sortedDays[i]; } }
      else { if (diff - 1 > gap) gap = diff - 1; run = 1; rStart = sortedDays[i]; }
    }
    let cur = 1, curIdx = sortedDays.length - 1;
    for (let i = sortedDays.length - 2; i >= 0 && nums[i + 1] - nums[i] === 1; i -= 1) { cur += 1; curIdx = i; }
    return { longest, longestStart: lStart, longestEnd: lEnd, current: cur, currentStart: sortedDays[curIdx], currentEnd: sortedDays[sortedDays.length - 1], activeDays: sortedDays.length, longestGapDays: gap };
  }

  function classifyArchetype({ heatmap, languages, workTypes, streaks, totals, monthly }) {
    const total = Math.max(1, totals.commits);
    let late = 0, dawn = 0, weekend = 0;
    for (let d = 0; d < 7; d += 1) for (let h = 0; h < 24; h += 1) {
      const c = heatmap[d]?.[h] || 0;
      if (h >= 21 || h <= 3) late += c;
      if (h >= 5 && h <= 9) dawn += c;
      if (d === 5 || d === 6) weekend += c;
    }
    const lateS = late / total, dawnS = dawn / total, wkS = weekend / total;
    const wt = Object.fromEntries(workTypes.map((w) => [w.key, w.pct / 100]));
    const hygiene = (wt.refactor || 0) + (wt.fix || 0) + (wt.test || 0);
    const churn = totals.additions > 0 ? totals.deletions / totals.additions : 0;
    const langs = languages.filter((l) => l.name !== "Other" && l.sharePct >= 5);
    const topShare = languages[0]?.sharePct ?? 100;
    const activeMonths = monthly.filter((m) => m.commits > 0).length;
    const raw = {
      "midnight-architect": clamp01(lateS / 0.38),
      "dawn-sprinter": clamp01(dawnS / 0.36),
      "weekend-shipper": clamp01(wkS / 0.38),
      "refactor-surgeon": clamp01((hygiene / 0.62) * 0.72 + clamp01(churn / 0.8) * 0.28),
      "polyglot-builder": clamp01((Math.min(langs.length, 5) / 5) * 0.68 + clamp01((70 - topShare) / 38) * 0.32),
      "steady-craftsperson": clamp01((activeMonths / 12) * 0.55 + clamp01((streaks.longest || 0) / 14) * 0.25 + clamp01((1 - wkS) / 0.85) * 0.2),
    };
    const ranked = ARCHETYPES.map((def) => ({ ...def, score: Math.round(raw[def.id] * 100) }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    const w = ranked[0], p = (v) => `${Math.round(v * 100)}%`;
    const copy = {
      "midnight-architect": [`${p(lateS)} of your commits landed between 21:00 and 03:59, turning quiet night hours into your peak shipping window.`, [`${p(lateS)} late-night focus`, `${totals.peakHour}:00 peak hour`, `${streaks.longest}d longest streak`]],
      "dawn-sprinter": [`${p(dawnS)} of your commits shipped between 05:00 and 09:59, clearing key milestones early in the day.`, [`${p(dawnS)} morning commits`, `${totals.peakHour}:00 peak hour`, `${activeMonths}/12 active months`]],
      "weekend-shipper": [`${p(wkS)} of your commits arrived on Saturdays and Sundays in deep uninterrupted blocks.`, [`${p(wkS)} weekend rhythm`, `${totals.repos} active repos`, `${activeMonths}/12 active months`]],
      "refactor-surgeon": [`${p(hygiene)} of your commits focused on fixes, refactors, and tests (${Math.round(churn * 100)}% trim ratio).`, [`${p(hygiene)} quality focus`, `${Math.round(churn * 100)}% trim ratio`, `${totals.activeDays} active days`]],
      "polyglot-builder": [`You shipped across ${langs.length} core languages with no single stack dominating (${Math.round(topShare)}% top share).`, [`${langs.length} core languages`, `${totals.repos} repos`, `${activeMonths}/12 active months`]],
      "steady-craftsperson": [`Active in ${activeMonths} of 12 months with a ${streaks.longest}-day peak streak of steady execution.`, [`${activeMonths}/12 active months`, `${streaks.longest}d longest streak`, `${totals.avgCommitsPerActiveDay} commits/day avg`]],
    };
    return { id: w.id, name: w.name, tagline: w.tagline, color: w.color, rationale: copy[w.id][0], traits: copy[w.id][1], scores: ranked.map(({ id, name, score, color }) => ({ id, name, score, color })) };
  }

  function buildReportFromPaste({ text, year = 2026, anonymize = false, handle = "@builder", timezone } = {}) {
    const targetYear = clampYear(year);
    const { timeZone, toLocal } = makeTzParts(timezone);
    const seen = new Set(), deduped = [];
    for (const c of parseGitLogText(text)) {
      if (seen.has(c.fullHash)) continue;
      seen.add(c.fullHash);
      const local = toLocal(c.isoDate);
      if (local) deduped.push({ ...c, local });
    }
    if (!deduped.length) throw new Error("No commits recognized. Run the copy-paste git log command above and paste its full output.");
    const yearCounts = new Map();
    deduped.forEach((c) => yearCounts.set(c.local.year, (yearCounts.get(c.local.year) || 0) + 1));
    const currentCommits = deduped.filter((c) => c.local.year === targetYear);
    if (!currentCommits.length) {
      const avail = [...yearCounts.entries()].sort((a, b) => b[0] - a[0]).map(([y, n]) => `${y} (${n})`).join(", ");
      throw new Error(`No commits found for ${targetYear}. Years detected: ${avail}.`);
    }
    const repoNames = [...new Set(deduped.map((c) => c.repo))].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }) || (a < b ? -1 : a > b ? 1 : 0));
    const anonMap = new Map(repoNames.map((n, i) => [n, i < GREEK.length ? `Project ${GREEK[i]}` : `Project ${i + 1}`]));
    const mapRepo = anonymize ? (r) => anonMap.get(r) || "Project Omega" : (r) => cleanRepo(r);

    const prevCommits = deduped.filter((c) => c.local.year === targetYear - 1);
    let yoy = null;
    if (prevCommits.length) {
      const pDays = new Set(), pRepos = new Set(), pMonthly = Array(12).fill(0);
      let pAdd = 0, pDel = 0;
      prevCommits.forEach((c) => { pDays.add(c.local.dateKey); pRepos.add(mapRepo(c.repo)); pMonthly[c.local.month - 1] += 1; pAdd += c.additions; pDel += c.deletions; });
      yoy = { prevYear: targetYear - 1, prevCommits: prevCommits.length, prevActiveDays: pDays.size, prevRepos: pRepos.size, prevAdditions: pAdd, prevDeletions: pDel, prevLongestStreak: computeStreaks([...pDays].sort()).longest, monthlyPrev: pMonthly };
    }

    const monthly = MONTHS.map((label, i) => ({ month: i + 1, label, commits: 0, additions: 0, deletions: 0, _days: new Set(), _repos: new Map(), highlight: "" }));
    const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
    const calendar = {}, dayMap = new Map(), repoMap = new Map(), langMap = new Map(), scopeMap = new Map(), authorMap = new Map();
    const workCounts = { feat: 0, fix: 0, refactor: 0, test: 0, docs: 0, chore: 0 };
    const sizeBuckets = { micro: 0, focused: 0, substantial: 0, mega: 0 };
    const sizes = [];
    let additions = 0, deletions = 0, filesChanged = 0, convCount = 0, hasNumstat = false;

    for (const c of currentCommits) {
      const rName = mapRepo(c.repo), L = c.local, lines = c.additions + c.deletions, sub = c.subject.slice(0, 96);
      if (c.filesChanged > 0) hasNumstat = true;
      additions += c.additions; deletions += c.deletions; filesChanged += c.filesChanged; sizes.push(lines);
      sizeBuckets[lines <= 10 ? "micro" : lines <= 50 ? "focused" : lines <= 250 ? "substantial" : "mega"] += 1;
      const m = monthly[L.month - 1];
      m.commits += 1; m.additions += c.additions; m.deletions += c.deletions; m._days.add(L.dateKey);
      m._repos.set(rName, (m._repos.get(rName) || 0) + 1);
      if (!m.highlight && sub) m.highlight = sub;
      heatmap[L.weekday][L.hour] += 1; calendar[L.dateKey] = (calendar[L.dateKey] || 0) + 1;
      const d = dayMap.get(L.dateKey) || { date: L.dateKey, commits: 0, additions: 0, deletions: 0, _repos: new Set(), highlight: "" };
      d.commits += 1; d.additions += c.additions; d.deletions += c.deletions; d._repos.add(rName);
      if (!d.highlight && sub) d.highlight = sub;
      dayMap.set(L.dateKey, d);
      const r = repoMap.get(rName) || { name: rName, commits: 0, additions: 0, deletions: 0, _days: new Set(), _langs: new Map(), monthly: Array(12).fill(0), workTypes: { feat: 0, fix: 0, refactor: 0, test: 0, docs: 0, chore: 0 }, first: L.dateKey, last: L.dateKey, topHighlights: [] };
      r.commits += 1; r.additions += c.additions; r.deletions += c.deletions; r._days.add(L.dateKey); r.monthly[L.month - 1] += 1;
      if (L.dateKey < r.first) r.first = L.dateKey;
      if (L.dateKey > r.last) r.last = L.dateKey;
      if (sub && r.topHighlights.length < 3 && !r.topHighlights.includes(sub)) r.topHighlights.push(sub);
      const wtKey = classifyWork(c.subject); workCounts[wtKey] += 1; r.workTypes[wtKey] += 1; repoMap.set(rName, r);
      const cm = c.subject.match(CONV_RE);
      if (cm) {
        convCount += 1;
        const rawSc = scrub(cm[2] || "").trim().toLowerCase();
        const sc = rawSc && !rawSc.includes("[redacted-") && rawSc.length <= 32 ? rawSc : "";
        if (sc) scopeMap.set(sc, (scopeMap.get(sc) || 0) + 1);
      }
      if (c.author) {
        const aKey = c.author.toLowerCase();
        const a = authorMap.get(aKey) || { name: c.author, commits: 0, _days: new Set(), _repos: new Map() };
        a.commits += 1; a._days.add(L.dateKey); a._repos.set(rName, (a._repos.get(rName) || 0) + 1); authorMap.set(aKey, a);
      }
      for (const [ext, info] of Object.entries(c.extStats)) {
        const def = EXT_LANG[ext]; if (!def) continue;
        const prev = langMap.get(def[0]) || { name: def[0], color: def[1], lines: 0, touches: 0 };
        prev.lines += info.added + info.deleted; prev.touches += info.touches; langMap.set(def[0], prev);
        r._langs.set(def[0], (r._langs.get(def[0]) || 0) + (info.added + info.deleted || info.touches));
      }
    }

    const total = currentCommits.length, sortedDays = Object.keys(calendar).sort();
    const weekdayTotals = Array.from({ length: 7 }, (_, wd) => heatmap[wd].reduce((a, b) => a + b, 0));
    const hourTotals = Array.from({ length: 24 }, (_, hr) => heatmap.reduce((a, row) => a + row[hr], 0));
    let heatmapMax = 0; heatmap.forEach((row) => row.forEach((v) => { if (v > heatmapMax) heatmapMax = v; }));
    const streaks = { ...computeStreaks(sortedDays), weekdayTotals, hourTotals };
    sizes.sort((a, b) => a - b); const mid = Math.floor(sizes.length / 2);
    const medianCommitLines = sizes.length % 2 ? sizes[mid] : Math.round((sizes[mid - 1] + sizes[mid]) / 2);
    const langArr = [...langMap.values()].sort((a, b) => (b.lines - a.lines) || (b.touches - a.touches));
    const useLines = langArr.some((l) => l.lines > 0);
    const langTotal = langArr.reduce((s, l) => s + (useLines ? l.lines : l.touches), 0) || 1;
    const languages = langArr.slice(0, 7).map((l) => ({ ...l, sharePct: Math.round(((useLines ? l.lines : l.touches) / langTotal) * 1000) / 10 }));
    const rest = langArr.slice(7);
    if (rest.length) {
      const score = rest.reduce((s, l) => s + (useLines ? l.lines : l.touches), 0);
      languages.push({ name: "Other", color: "#6f7772", lines: rest.reduce((s, l) => s + l.lines, 0), touches: rest.reduce((s, l) => s + l.touches, 0), sharePct: Math.round((score / langTotal) * 1000) / 10 });
    }
    const workTypes = WORK_TYPES.map((w) => ({ ...w, count: workCounts[w.key], pct: Math.round((workCounts[w.key] / total) * 1000) / 10 }));
    const commitSizes = [["micro", "Micro", "<=10L"], ["focused", "Focused", "11-50L"], ["substantial", "Substantial", "51-250L"], ["mega", "Mega", ">250L"]]
      .map(([key, label, rangeLabel]) => ({ key, label, rangeLabel, count: sizeBuckets[key], pct: Math.round((sizeBuckets[key] / total) * 1000) / 10 }));
    const topScopes = [...scopeMap.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([scope, count]) => ({ scope, count, pct: Math.round((count / Math.max(1, convCount)) * 1000) / 10 }));
    const repos = [...repoMap.values()].sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name)).map((r) => ({
      name: r.name, commits: r.commits, sharePct: Math.round((r.commits / total) * 1000) / 10, additions: r.additions, deletions: r.deletions,
      activeDays: r._days.size, topLanguage: [...r._langs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "Mixed",
      releaseTags: 0, monthly: r.monthly, workTypes: r.workTypes, firstCommitDate: r.first, lastCommitDate: r.last, topHighlights: r.topHighlights, tags: [],
    }));
    const contributors = authorMap.size > 1
      ? [...authorMap.values()].sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name)).slice(0, 8).map((a) => ({
          name: a.name, commits: a.commits, sharePct: Math.round((a.commits / total) * 1000) / 10,
          activeDays: a._days.size, topRepo: [...a._repos.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || "",
        }))
      : [];
    const calendarDetails = {};
    dayMap.forEach((d, k) => { calendarDetails[k] = { commits: d.commits, additions: d.additions, deletions: d.deletions, repos: [...d._repos].sort(), highlight: d.highlight }; });
    const biggestDays = [...dayMap.values()].sort((a, b) => b.commits - a.commits || (b.additions + b.deletions) - (a.additions + a.deletions)).slice(0, 5)
      .map((d) => ({ date: d.date, commits: d.commits, additions: d.additions, deletions: d.deletions, repos: [...d._repos].sort(), highlight: d.highlight }));
    const milestones = biggestDays.slice(0, 3).map((d) => ({ type: "burst", date: d.date, repo: d.repos[0] || "Multiple repos", title: `${d.commits}-commit peak day`, detail: d.highlight || `Shipped across ${d.repos.length} repos` }));
    const monthlyOut = monthly.map(({ _days, _repos, ...restM }) => ({ ...restM, activeDays: _days.size, topRepo: [..._repos.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "" }));
    const totals = {
      commits: total, activeDays: sortedDays.length, repos: repos.length, additions, deletions, netLines: additions - deletions,
      netFilesChanged: filesChanged, releaseTags: 0, avgCommitsPerActiveDay: Math.round((total / sortedDays.length) * 10) / 10,
      peakHour: String(hourTotals.indexOf(Math.max(...hourTotals))).padStart(2, "0"),
      peakWeekday: WEEKDAYS[weekdayTotals.indexOf(Math.max(...weekdayTotals))] || "Mon",
      weekendPct: Math.round(((weekdayTotals[5] + weekdayTotals[6]) / total) * 1000) / 10,
      lateNightPct: Math.round((hourTotals.reduce((s, v, h) => (h >= 21 || h <= 3 ? s + v : s), 0) / total) * 1000) / 10,
      medianCommitLines, atomicCommitPct: Math.round(((sizeBuckets.micro + sizeBuckets.focused) / total) * 1000) / 10,
      conventionalPct: Math.round((convCount / total) * 1000) / 10,
    };
    if (yoy) { yoy.commitsDeltaPct = pctDelta(totals.commits, yoy.prevCommits); yoy.activeDaysDeltaPct = pctDelta(totals.activeDays, yoy.prevActiveDays); yoy.reposDelta = totals.repos - yoy.prevRepos; yoy.streakDelta = streaks.longest - yoy.prevLongestStreak; }
    return {
      meta: {
        schemaVersion: "2.0.0", generatedAt: new Date().toISOString(), year: targetYear, compareYear: yoy ? targetYear - 1 : null,
        title: `Git Wrapped ${targetYear}`, handle: scrub(handle || "@builder").slice(0, 40) || "@builder",
        authorScope: `Pasted git log (${repos.length} ${repos.length === 1 ? "repo" : "repos"})`,
        timezone: timeZone, anonymized: Boolean(anonymize), sourceMode: "paste", repoCount: repos.length,
        warnings: hasNumstat ? [] : ["No --numstat lines detected; line diffs and language shares default to 0."],
      },
      totals, yoy, monthly: monthlyOut, heatmap, heatmapMax, calendar, calendarDetails,
      streaks, languages, workTypes, commitSizes, topScopes, repos, contributors, biggestDays, milestones,
      archetype: classifyArchetype({ heatmap, languages, workTypes, streaks, totals, monthly: monthlyOut }),
    };
  }

  GW.pasteAnalyzer = { parseGitLogText, buildReportFromPaste, getPasteCommand };
})(window);
