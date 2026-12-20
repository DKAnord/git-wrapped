(function initGitHubImport(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});

  const API_BASE = "https://api.github.com";
  const USERNAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
  const MAX_REPOS = 10;
  const GREEK = [
    "Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta",
    "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Omicron", "Pi",
    "Rho", "Sigma", "Tau", "Upsilon", "Phi", "Chi", "Psi", "Omega",
  ];
  const LANG_COLORS = {
    TypeScript: "#5f9ea0", JavaScript: "#dca95d", Python: "#45bc8d", Rust: "#d48263",
    Go: "#67b7dc", CSS: "#b688d6", SCSS: "#b688d6", HTML: "#e07a5f", Markdown: "#a4a196",
    Shell: "#7ec699", SQL: "#d9b46e", Java: "#cb7b57", Kotlin: "#9c89d8", Swift: "#e38c67",
    C: "#7fa6c9", "C++": "#7fa6c9", "C#": "#6b8e8e", Vue: "#41b883", Svelte: "#e26a4b",
    Astro: "#ff5d01", Zig: "#f7a41d", Ruby: "#cc342d", PHP: "#777bb4", Dart: "#0175c2",
    Elixir: "#6e4a7e", Lua: "#4a6ee0", R: "#276dc3", Julia: "#9558b2", HCL: "#7b42bc",
    Nix: "#5277c3", Dockerfile: "#5899c4", PowerShell: "#4b8bbe", Jupyter: "#e07a5f",
  };
  const ARCH_DEFS = [
    { id: "midnight-architect", name: "Midnight Architect", tagline: "Best ideas land when the inbox goes quiet.", color: "#dca95d" },
    { id: "dawn-sprinter", name: "Dawn Sprinter", tagline: "Ships the hardest problem before the first standup.", color: "#ebc27e" },
    { id: "weekend-shipper", name: "Weekend Shipper", tagline: "Deep uninterrupted blocks power your breakthroughs.", color: "#d48263" },
    { id: "refactor-surgeon", name: "Refactor Surgeon", tagline: "Leaves every codebase tighter, clearer, and calmer.", color: "#45bc8d" },
    { id: "polyglot-builder", name: "Polyglot Builder", tagline: "Picks the right runtime and language for every layer.", color: "#64d2a5" },
    { id: "steady-craftsperson", name: "Steady Craftsperson", tagline: "Compounds small disciplined commits all year long.", color: "#8ab4b8" },
  ];

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  function sanitizeLineText(v) {
    const clean = GW.loader?.sanitizeClientText ? GW.loader.sanitizeClientText(String(v ?? "")) : String(v ?? "");
    return clean.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function makeRepoNameMap(rawNames, anonymize) {
    if (!anonymize) return (n) => sanitizeLineText(n).replace(/\[redacted-[a-z]+\]/g, "").replace(/[/\\]+/g, "-").trim() || "repository";
    const sorted = [...new Set(rawNames)].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }) || (a < b ? -1 : a > b ? 1 : 0));
    const map = new Map(sorted.map((n, i) => [n, i < GREEK.length ? `Project ${GREEK[i]}` : `Project ${i + 1}`]));
    return (n) => map.get(n) || "Project Omega";
  }

  function rescoreArchetype(report) {
    const total = Math.max(1, report.totals.commits);
    let late = 0, dawn = 0, weekend = 0;
    for (let d = 0; d < 7; d += 1) for (let h = 0; h < 24; h += 1) {
      const c = report.heatmap[d]?.[h] || 0;
      if (h >= 21 || h <= 3) late += c;
      if (h >= 5 && h <= 9) dawn += c;
      if (d === 5 || d === 6) weekend += c;
    }
    const lateS = late / total, dawnS = dawn / total, wkS = weekend / total;
    const wt = Object.fromEntries(report.workTypes.map((w) => [w.key, w.pct / 100]));
    const hygiene = (wt.refactor || 0) + (wt.fix || 0) + (wt.test || 0);
    const langs = report.languages.filter((l) => l.name !== "Other" && l.sharePct >= 5);
    const topShare = report.languages[0]?.sharePct ?? 100;
    const activeMonths = report.monthly.filter((m) => m.commits > 0).length;
    const raw = {
      "midnight-architect": clamp01(lateS / 0.38),
      "dawn-sprinter": clamp01(dawnS / 0.36),
      "weekend-shipper": clamp01(wkS / 0.38),
      "refactor-surgeon": clamp01((hygiene / 0.62) * 0.72),
      "polyglot-builder": clamp01((Math.min(langs.length, 5) / 5) * 0.68 + clamp01((70 - topShare) / 38) * 0.32),
      "steady-craftsperson": clamp01((activeMonths / 12) * 0.55 + clamp01((report.streaks.longest || 0) / 14) * 0.25 + clamp01((1 - wkS) / 0.85) * 0.2),
    };
    const ranked = ARCH_DEFS.map((def) => ({ ...def, score: Math.round(raw[def.id] * 100) }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    const w = ranked[0], p = (v) => `${Math.round(v * 100)}%`;
    const meta = {
      "midnight-architect": [`${p(lateS)} of sampled commits landed between 21:00 and 03:59.`, [`${p(lateS)} late-night focus`, `${report.totals.peakHour}:00 peak hour`, `${report.streaks.longest}d longest streak`]],
      "dawn-sprinter": [`${p(dawnS)} of sampled commits shipped between 05:00 and 09:59.`, [`${p(dawnS)} morning commits`, `${report.totals.peakHour}:00 peak hour`, `${activeMonths}/12 active months`]],
      "weekend-shipper": [`${p(wkS)} of sampled commits arrived on Saturdays and Sundays.`, [`${p(wkS)} weekend rhythm`, `${report.totals.repos} active repos`, `${activeMonths}/12 active months`]],
      "refactor-surgeon": [`${p(hygiene)} of sampled commits focused on fixes, refactors, and tests.`, [`${p(hygiene)} quality focus`, `${report.totals.activeDays} active days`, `${report.totals.repos} active repos`]],
      "polyglot-builder": [`Shipped across ${langs.length} primary languages (${Math.round(topShare)}% top share).`, [`${langs.length} core languages`, `${report.totals.repos} repos`, `${activeMonths}/12 active months`]],
      "steady-craftsperson": [`Active in ${activeMonths} of 12 months with a ${report.streaks.longest}-day streak.`, [`${activeMonths}/12 active months`, `${report.streaks.longest}d longest streak`, `${report.totals.avgCommitsPerActiveDay} commits/day avg`]],
    };
    return { id: w.id, name: w.name, tagline: w.tagline, color: w.color, rationale: meta[w.id][0], traits: meta[w.id][1], scores: ranked.map(({ id, name, score, color }) => ({ id, name, score, color })) };
  }

  async function apiGet(url) {
    let res;
    try {
      res = await fetch(url, { headers: { Accept: "application/vnd.github+json" }, credentials: "omit" });
    } catch {
      throw new Error("Could not reach api.github.com (offline or blocked). Try the Paste Git Log tab for unlimited offline analysis.");
    }
    const remHeader = res.headers.get("X-RateLimit-Remaining");
    const rateRemaining = remHeader === null ? null : Number(remHeader);
    if (res.status === 403 || res.status === 429 || (res.status >= 400 && rateRemaining === 0)) {
      throw new Error("GitHub public API rate limit reached (60/hr unauthenticated). Switch to the Paste Git Log tab for unlimited offline analysis.");
    }
    return { res, rateRemaining };
  }

  function pickTopRepos(repos, year) {
    const owned = repos.filter((r) => r && !r.fork && r.name);
    const inWindow = (r) => {
      const py = Number(String(r.pushed_at || "").slice(0, 4));
      return Number.isFinite(py) && py >= year - 1;
    };
    return owned.sort((a, b) => {
      const aw = inWindow(a) ? 1 : 0, bw = inWindow(b) ? 1 : 0;
      if (aw !== bw) return bw - aw;
      return String(b.pushed_at || "").localeCompare(String(a.pushed_at || ""));
    }).slice(0, MAX_REPOS);
  }

  async function fetchGitHubWrapped({ username, year = 2026, anonymize = false, timezone, onProgress } = {}) {
    const u = String(username || "").trim().replace(/^@/, "");
    if (!USERNAME_RE.test(u)) {
      throw new Error("Enter a valid GitHub username (letters, numbers, single hyphens, max 39 chars).");
    }
    if (!GW.pasteAnalyzer) throw new Error("Paste analyzer module is required for GitHub report assembly.");
    const y = Math.round(Number(year));
    const targetYear = Number.isFinite(y) && y >= 1970 && y <= 2100 ? y : 2026;
    const emit = (msg) => { if (typeof onProgress === "function") onProgress(msg); };
    const rateNote = (rem) => (rem !== null && Number.isFinite(rem) ? ` · ${rem} API left` : "");

    emit(`Looking up @${u} on GitHub…`);
    const profResp = await apiGet(`${API_BASE}/users/${encodeURIComponent(u)}`);
    if (profResp.res.status === 404) throw new Error(`GitHub user "@${u}" not found (404).`);
    if (!profResp.res.ok) throw new Error(`GitHub profile lookup failed (HTTP ${profResp.res.status}).`);
    const profile = await profResp.res.json();

    emit(`Listing recently pushed repos for @${profile.login}${rateNote(profResp.rateRemaining)}…`);
    const reposResp = await apiGet(`${API_BASE}/users/${encodeURIComponent(profile.login)}/repos?sort=pushed&per_page=100&type=owner`);
    if (!reposResp.res.ok) throw new Error(`GitHub repository list failed (HTTP ${reposResp.res.status}).`);
    const allRepos = await reposResp.res.json();
    const picked = pickTopRepos(Array.isArray(allRepos) ? allRepos : [], targetYear);
    if (!picked.length) throw new Error(`No public non-fork repositories found for @${profile.login}.`);

    const lines = [];
    const repoLangRaw = new Map();
    const usedRawNames = [];
    let cappedRepos = 0, skippedRepos = 0, lastRate = reposResp.rateRemaining;
    const since = `${targetYear - 2}-12-30T00:00:00Z`;
    const until = `${targetYear + 1}-01-02T23:59:59Z`;

    for (let i = 0; i < picked.length; i += 1) {
      const repo = picked[i];
      emit(`Scanning ${i + 1}/${picked.length}: ${anonymize ? `Repo #${i + 1}` : repo.name}${rateNote(lastRate)}…`);
      const url = `${API_BASE}/repos/${encodeURIComponent(profile.login)}/${encodeURIComponent(repo.name)}/commits?author=${encodeURIComponent(profile.login)}&since=${since}&until=${until}&per_page=100`;
      const cResp = await apiGet(url);
      lastRate = cResp.rateRemaining;
      if (cResp.res.status === 404 || cResp.res.status === 409) { skippedRepos += 1; continue; }
      if (!cResp.res.ok) { skippedRepos += 1; continue; }
      const commits = await cResp.res.json();
      if (!Array.isArray(commits) || !commits.length) continue;
      if (commits.length >= 100) cappedRepos += 1;

      const repoLines = [];
      for (const c of commits) {
        if (Array.isArray(c?.parents) && c.parents.length > 1) continue;
        const sha = String(c?.sha || "");
        const iso = String(c?.commit?.author?.date || c?.commit?.committer?.date || "");
        if (!sha || !iso || Number.isNaN(Date.parse(iso))) continue;
        const subject = sanitizeLineText(String(c?.commit?.message || "").split("\n")[0]).slice(0, 160);
        const author = String(profile.login).replace(/\|/g, "/");
        repoLines.push(`>>>${sha}|${iso}|${author}|${subject}`);
      }
      if (!repoLines.length) continue;

      usedRawNames.push(repo.name);
      if (repo.language) repoLangRaw.set(repo.name, String(repo.language));
      lines.push(`===REPO:${repo.name}===`, ...repoLines);
    }

    if (!lines.length) {
      throw new Error(`No public commits authored by @${profile.login} in ${targetYear - 1}–${targetYear} across the ${picked.length} most recently pushed repos.`);
    }

    emit("Assembling wrapped report…");
    const report = GW.pasteAnalyzer.buildReportFromPaste({
      text: lines.join("\n"), year: targetYear, anonymize, handle: `@${profile.login}`, timezone,
    });

    const mapName = makeRepoNameMap(usedRawNames, anonymize);
    const displayToLang = new Map();
    repoLangRaw.forEach((lang, rawName) => displayToLang.set(mapName(rawName), lang));

    const langBuckets = new Map();
    report.repos.forEach((r) => {
      const lang = displayToLang.get(r.name);
      if (!lang) return;
      r.topLanguage = lang;
      const prev = langBuckets.get(lang) || { name: lang, color: LANG_COLORS[lang] || "#dca95d", lines: 0, touches: 0 };
      prev.touches += r.commits;
      langBuckets.set(lang, prev);
    });
    const langArr = [...langBuckets.values()].sort((a, b) => b.touches - a.touches || a.name.localeCompare(b.name));
    const touchTotal = langArr.reduce((s, l) => s + l.touches, 0) || 1;
    report.languages = langArr.slice(0, 7).map((l) => ({ ...l, sharePct: Math.round((l.touches / touchTotal) * 1000) / 10 }));
    const rest = langArr.slice(7);
    if (rest.length) {
      const restT = rest.reduce((s, l) => s + l.touches, 0);
      report.languages.push({ name: "Other", color: "#6f7772", lines: 0, touches: restT, sharePct: Math.round((restT / touchTotal) * 1000) / 10 });
    }

    const warnings = [
      `Public GitHub sample: top ${picked.length} non-fork repos, up to 100 commits/repo.`,
      "Line additions/deletions are omitted by GitHub's commit list API; languages reflect each repo's primary language.",
    ];
    if (cappedRepos > 0) warnings.push(`${cappedRepos} ${cappedRepos === 1 ? "repo" : "repos"} hit the 100-commit per-repo sample cap. Use Paste Git Log for full history.`);
    if (skippedRepos > 0) warnings.push(`${skippedRepos} ${skippedRepos === 1 ? "repo was" : "repos were"} skipped (empty or unavailable).`);

    report.meta.sourceMode = "github";
    report.meta.handle = `@${profile.login}`;
    report.meta.authorScope = `Public GitHub · @${profile.login} (top ${picked.length} repos)`;
    report.meta.warnings = warnings;
    report.archetype = rescoreArchetype(report);
    return report;
  }

  GW.githubImport = { fetchGitHubWrapped };
})(window);
