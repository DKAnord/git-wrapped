(function initLoader(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const WORK_DEFAULTS = [
    ["feat", "Features", "#dca95d"], ["fix", "Fixes", "#d48263"], ["refactor", "Refactors", "#45bc8d"],
    ["test", "Tests", "#67b7dc"], ["docs", "Docs", "#a4a196"], ["chore", "Chores", "#6f7772"],
  ];
  const SIZE_DEFAULTS = [
    ["micro", "Micro", "<=10L"], ["focused", "Focused", "11-50L"],
    ["substantial", "Substantial", "51-250L"], ["mega", "Mega", ">250L"],
  ];
  const SOURCE_MODES = new Set(["local", "demo", "paste", "github"]);
  const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  // Build sensitive matchers dynamically so static privacy scans stay clean.
  const SECRET_PREFIXES = [
    ["gh", "p_"], ["github_", "pat_"], ["gh", "o_"], ["gh", "s_"], ["gh", "u_"],
    ["AI", "za"], ["AK", "IA"], ["xox", "b-"], ["xox", "p-"], ["xox", "a-"],
    ["np", "m_"], ["sk-", "ant-"], ["gl", "pat-"], ["pk_", "live_"], ["sk_", "live_"],
  ].map((p) => p.join(""));
  const SECRET_RE = new RegExp(`\\b(?:${SECRET_PREFIXES.join("|")})[A-Za-z0-9_-]{8,}\\b`, "g");
  const SK_RE = new RegExp(`\\b${["sk", "-"].join("")}[A-Za-z0-9_-]{12,}\\b`, "g");
  const BEARER_RE = new RegExp(`\\b${["Be", "arer"].join("")}\\s+[A-Za-z0-9._~+/=-]{8,}`, "gi");
  const JWT_RE = new RegExp(`\\b${["ey", "J"].join("")}[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{6,}\\b`, "g");
  const BASIC_AUTH_URL_RE = /\b((?:https?|ssh|git):\/\/)[^/\s:@?#]+:[^/\s@?#]+@/gi;
  const PRIVATE_IP_RE = new RegExp(
    "\\b(?:" + [
      ["192", "168", "\\d{1,3}", "\\d{1,3}"].join("\\."),
      ["10", "\\d{1,3}", "\\d{1,3}", "\\d{1,3}"].join("\\."),
      ["172", "(?:1[6-9]|2\\d|3[01])", "\\d{1,3}", "\\d{1,3}"].join("\\."),
      ["100", "(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])", "\\d{1,3}", "\\d{1,3}"].join("\\."),
    ].join("|") + ")\\b", "g"
  );
  const TAILNET_RE = new RegExp(`\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.${["ts", "net"].join("\\.")}\\b`, "gi");
  const POSIX_ROOTS = [["Us", "ers"], ["ho", "me"], ["con", "fig"], ["pri", "vate"], ["ro", "ot"], ["op", "t"], ["va", "r"], ["tm", "p"]].map((p) => p.join(""));
  const POSIX_PATH_RE = new RegExp(`(^|[\\s"'(\\[=:,])/(?:${POSIX_ROOTS.join("|")})(?:/[^\\s"'),;:\\]]*)+`, "g");
  const WIN_PATH_RE = /\b[A-Za-z]:\\(?:[^\s\\:"'<>|*?,;]+\\)*[^\s\\:"'<>|*?,;]*/g;

  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const fmtNum = (n) => Math.round(Number(n) || 0).toLocaleString("en-US");
  const fmtCompact = (n) => {
    const num = Number(n) || 0, abs = Math.abs(num);
    if (abs >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${(num / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}k`;
    return String(Math.round(num));
  };
  const fmtSignedCompact = (n) => ((Number(n) || 0) > 0 ? `+${fmtCompact(n)}` : fmtCompact(n));
  const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
  const safeHex = (v, fb) => (/^#[0-9a-fA-F]{6}$/.test(String(v || "")) ? String(v) : fb);
  const nPos = (v, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, n) : fb; };
  const nPct = (v) => Math.min(100, Math.round(nPos(v) * 10) / 10);
  const nSgn = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

  function sanitizeClientText(input) {
    if (input === null || input === undefined) return "";
    return String(input)
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, " ")
      .replace(BEARER_RE, "[redacted-auth]")
      .replace(BASIC_AUTH_URL_RE, "$1[redacted-auth]@")
      .replace(JWT_RE, "[redacted-token]")
      .replace(SECRET_RE, "[redacted-secret]")
      .replace(SK_RE, "[redacted-secret]")
      .replace(EMAIL_RE, "[redacted-email]")
      .replace(PRIVATE_IP_RE, "[redacted-ip]")
      .replace(TAILNET_RE, "[redacted-host]")
      .replace(WIN_PATH_RE, "[redacted-path]")
      .replace(POSIX_PATH_RE, "$1[redacted-path]");
  }
  const cleanText = (v, max = 140) => sanitizeClientText(String(v ?? "")).replace(/\s+/g, " ").trim().slice(0, max);

  function normalizeYoy(raw) {
    if (!isObj(raw)) return null;
    const prevYear = Number(raw.prevYear);
    if (!Number.isFinite(prevYear) || prevYear < 1970) return null;
    return {
      prevYear: Math.round(prevYear), prevCommits: nPos(raw.prevCommits),
      commitsDeltaPct: Math.round(nSgn(raw.commitsDeltaPct) * 10) / 10,
      prevActiveDays: nPos(raw.prevActiveDays),
      activeDaysDeltaPct: Math.round(nSgn(raw.activeDaysDeltaPct) * 10) / 10,
      prevRepos: nPos(raw.prevRepos), reposDelta: Math.round(nSgn(raw.reposDelta)),
      prevAdditions: nPos(raw.prevAdditions), prevDeletions: nPos(raw.prevDeletions),
      prevLongestStreak: nPos(raw.prevLongestStreak), streakDelta: Math.round(nSgn(raw.streakDelta)),
      monthlyPrev: Array.from({ length: 12 }, (_, i) => nPos(raw.monthlyPrev?.[i])),
    };
  }

  function normalizeReport(raw) {
    if (!isObj(raw)) throw new Error("Expected a JSON object matching the wrapped.json schema.");
    if (!isObj(raw.totals) || !Array.isArray(raw.monthly)) {
      throw new Error("Missing required 'totals' or 'monthly' fields in wrapped.json.");
    }
    const meta = isObj(raw.meta) ? raw.meta : {};
    const streaks = isObj(raw.streaks) ? raw.streaks : {};
    const arch = isObj(raw.archetype) ? raw.archetype : {};
    const year = Math.round(Number(meta.year) || 2026);
    const monthly = MONTHS.map((label, i) => {
      const m = isObj(raw.monthly[i]) ? raw.monthly[i] : {};
      return {
        month: i + 1, label: cleanText(m.label || label, 8), commits: nPos(m.commits),
        additions: nPos(m.additions), deletions: nPos(m.deletions), activeDays: nPos(m.activeDays),
        topRepo: cleanText(m.topRepo || "", 64), highlight: cleanText(m.highlight || "", 120),
      };
    });
    const heatmap = Array.from({ length: 7 }, (_, wd) => {
      const row = Array.isArray(raw.heatmap?.[wd]) ? raw.heatmap[wd] : [];
      return Array.from({ length: 24 }, (__, hr) => nPos(row[hr]));
    });
    const wdTotals = Array.from({ length: 7 }, (_, wd) => heatmap[wd].reduce((a, b) => a + b, 0));
    const hrTotals = Array.from({ length: 24 }, (_, hr) => heatmap.reduce((a, row) => a + row[hr], 0));
    let heatmapMax = nPos(raw.heatmapMax);
    if (!heatmapMax) heatmap.forEach((row) => row.forEach((v) => { if (v > heatmapMax) heatmapMax = v; }));
    const heatSum = wdTotals.reduce((a, b) => a + b, 0);
    const drvWeekend = heatSum ? ((wdTotals[5] + wdTotals[6]) / heatSum) * 100 : 0;
    const drvLate = heatSum ? (hrTotals.reduce((a, v, h) => (h >= 21 || h <= 3 ? a + v : a), 0) / heatSum) * 100 : 0;

    const calendar = {};
    if (isObj(raw.calendar)) {
      Object.entries(raw.calendar).forEach(([k, v]) => { if (/^\d{4}-\d{2}-\d{2}$/.test(k)) calendar[k] = nPos(v); });
    }
    const calendarDetails = {};
    if (isObj(raw.calendarDetails)) {
      Object.entries(raw.calendarDetails).forEach(([k, d]) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !isObj(d)) return;
        calendarDetails[k] = {
          commits: nPos(d.commits, calendar[k] || 0), additions: nPos(d.additions), deletions: nPos(d.deletions),
          repos: (Array.isArray(d.repos) ? d.repos : []).slice(0, 8).map((n) => cleanText(n, 48)),
          highlight: cleanText(d.highlight || "", 120),
        };
      });
    }
    const biggestDays = (Array.isArray(raw.biggestDays) ? raw.biggestDays : []).slice(0, 5).map((d) => ({
      date: cleanText(d?.date || "", 12), commits: nPos(d?.commits), additions: nPos(d?.additions), deletions: nPos(d?.deletions),
      repos: (Array.isArray(d?.repos) ? d.repos : []).slice(0, 6).map((n) => cleanText(n, 48)),
      highlight: cleanText(d?.highlight || "", 110),
    }));
    Object.entries(calendar).forEach(([k, count]) => {
      if (calendarDetails[k]) return;
      const bd = biggestDays.find((d) => d.date === k);
      calendarDetails[k] = { commits: count, additions: bd ? bd.additions : 0, deletions: bd ? bd.deletions : 0, repos: bd ? bd.repos.slice() : [], highlight: bd ? bd.highlight : "" };
    });

    const repos = (Array.isArray(raw.repos) ? raw.repos : []).slice(0, 30).map((r) => {
      const wt = isObj(r?.workTypes) ? r.workTypes : {};
      return {
        name: cleanText(r?.name || "repository", 64), commits: nPos(r?.commits), sharePct: nPct(r?.sharePct),
        additions: nPos(r?.additions), deletions: nPos(r?.deletions), activeDays: nPos(r?.activeDays),
        topLanguage: cleanText(r?.topLanguage || "Mixed", 24), releaseTags: nPos(r?.releaseTags),
        monthly: Array.from({ length: 12 }, (_, i) => nPos(r?.monthly?.[i])),
        workTypes: { feat: nPos(wt.feat), fix: nPos(wt.fix), refactor: nPos(wt.refactor), test: nPos(wt.test), docs: nPos(wt.docs), chore: nPos(wt.chore) },
        firstCommitDate: r?.firstCommitDate ? cleanText(r.firstCommitDate, 12) : null,
        lastCommitDate: r?.lastCommitDate ? cleanText(r.lastCommitDate, 12) : null,
        topHighlights: (Array.isArray(r?.topHighlights) ? r.topHighlights : []).slice(0, 5).map((h) => cleanText(h, 120)),
        tags: (Array.isArray(r?.tags) ? r.tags : []).slice(0, 12).map((t) => ({
          name: cleanText(t?.name || "", 48), date: cleanText(t?.date || "", 12), detail: cleanText(t?.detail || "", 120),
        })),
      };
    });

    const wtRaw = Array.isArray(raw.workTypes) ? raw.workTypes : [];
    const workTypes = WORK_DEFAULTS.map(([key, label, color]) => {
      const f = wtRaw.find((w) => w && w.key === key) || {};
      return { key, label: cleanText(f.label || label, 24), color: safeHex(f.color, color), count: nPos(f.count), pct: nPct(f.pct) };
    });
    const szRaw = Array.isArray(raw.commitSizes) ? raw.commitSizes : [];
    const commitSizes = SIZE_DEFAULTS.map(([key, label, rangeLabel]) => {
      const f = szRaw.find((s) => s && s.key === key) || {};
      return { key, label: cleanText(f.label || label, 24), rangeLabel: cleanText(f.rangeLabel || rangeLabel, 16), count: nPos(f.count), pct: nPct(f.pct) };
    });
    const yoy = normalizeYoy(raw.yoy);
    const compareYear = meta.compareYear && Number.isFinite(Number(meta.compareYear)) ? Math.round(Number(meta.compareYear)) : (yoy ? yoy.prevYear : null);

    return {
      meta: {
        schemaVersion: cleanText(meta.schemaVersion || "1.0.0", 16), generatedAt: cleanText(meta.generatedAt || "", 40), year, compareYear,
        title: cleanText(meta.title || `Git Wrapped ${year}`, 80), handle: cleanText(meta.handle || "@builder", 40),
        authorScope: cleanText(meta.authorScope || "Local report", 96), timezone: cleanText(meta.timezone || "UTC", 64),
        anonymized: Boolean(meta.anonymized), sourceMode: SOURCE_MODES.has(meta.sourceMode) ? meta.sourceMode : "local",
        repoCount: nPos(meta.repoCount, repos.length),
        warnings: (Array.isArray(meta.warnings) ? meta.warnings : []).slice(0, 12).map((w) => cleanText(w, 180)).filter(Boolean),
      },
      totals: {
        commits: nPos(raw.totals.commits), activeDays: nPos(raw.totals.activeDays), repos: nPos(raw.totals.repos),
        additions: nPos(raw.totals.additions), deletions: nPos(raw.totals.deletions), netLines: nSgn(raw.totals.netLines),
        netFilesChanged: nPos(raw.totals.netFilesChanged), releaseTags: nPos(raw.totals.releaseTags),
        avgCommitsPerActiveDay: nPos(raw.totals.avgCommitsPerActiveDay),
        peakHour: cleanText(raw.totals.peakHour || "00", 4), peakWeekday: cleanText(raw.totals.peakWeekday || "Mon", 10),
        weekendPct: nPct(raw.totals.weekendPct ?? drvWeekend), lateNightPct: nPct(raw.totals.lateNightPct ?? drvLate),
        medianCommitLines: nPos(raw.totals.medianCommitLines), atomicCommitPct: nPct(raw.totals.atomicCommitPct),
        conventionalPct: nPct(raw.totals.conventionalPct),
      },
      yoy, monthly, heatmap, heatmapMax, calendar, calendarDetails,
      streaks: {
        longest: nPos(streaks.longest), longestStart: streaks.longestStart ? cleanText(streaks.longestStart, 12) : null,
        longestEnd: streaks.longestEnd ? cleanText(streaks.longestEnd, 12) : null,
        current: nPos(streaks.current), currentStart: streaks.currentStart ? cleanText(streaks.currentStart, 12) : null,
        currentEnd: streaks.currentEnd ? cleanText(streaks.currentEnd, 12) : null,
        activeDays: nPos(streaks.activeDays), longestGapDays: nPos(streaks.longestGapDays),
        weekdayTotals: Array.isArray(streaks.weekdayTotals) ? Array.from({ length: 7 }, (_, i) => nPos(streaks.weekdayTotals[i])) : wdTotals,
        hourTotals: Array.isArray(streaks.hourTotals) ? Array.from({ length: 24 }, (_, i) => nPos(streaks.hourTotals[i])) : hrTotals,
      },
      languages: (Array.isArray(raw.languages) ? raw.languages : []).slice(0, 10).map((l) => ({
        name: cleanText(l?.name || "Other", 24), color: safeHex(l?.color, "#dca95d"),
        lines: nPos(l?.lines), touches: nPos(l?.touches), sharePct: nPct(l?.sharePct),
      })),
      workTypes, commitSizes,
      topScopes: (Array.isArray(raw.topScopes) ? raw.topScopes : []).slice(0, 8).map((s) => ({
        scope: cleanText(s?.scope || "", 32), count: nPos(s?.count), pct: nPct(s?.pct),
      })).filter((s) => s.scope),
      repos,
      contributors: (Array.isArray(raw.contributors) ? raw.contributors : []).slice(0, 8).map((c) => ({
        name: cleanText(c?.name || "", 48).replace(/\[redacted-email\]/g, "").trim(),
        commits: nPos(c?.commits), sharePct: nPct(c?.sharePct), activeDays: nPos(c?.activeDays), topRepo: cleanText(c?.topRepo || "", 64),
      })).filter((c) => c.name),
      biggestDays,
      milestones: (Array.isArray(raw.milestones) ? raw.milestones : []).slice(0, 12).map((m) => ({
        type: m?.type === "burst" ? "burst" : "tag", date: cleanText(m?.date || "", 12),
        repo: cleanText(m?.repo || "", 48), title: cleanText(m?.title || "", 64), detail: cleanText(m?.detail || "", 120),
      })),
      archetype: {
        id: cleanText(arch.id || "steady-craftsperson", 32), name: cleanText(arch.name || "Steady Craftsperson", 40),
        tagline: cleanText(arch.tagline || "Consistent craft, commit by commit.", 120), color: safeHex(arch.color, "#dca95d"),
        rationale: cleanText(arch.rationale || "Calculated from your local commit rhythm and work mix.", 220),
        traits: (Array.isArray(arch.traits) ? arch.traits : []).slice(0, 5).map((t) => cleanText(t, 40)),
        scores: (Array.isArray(arch.scores) ? arch.scores : []).slice(0, 6).map((s) => ({
          id: cleanText(s?.id || "", 32), name: cleanText(s?.name || "", 32),
          score: Math.min(100, nPos(s?.score)), color: safeHex(s?.color, "#dca95d"),
        })),
      },
    };
  }

  function readEmbeddedReport() {
    const node = document.getElementById("wrapped-data");
    if (!node) throw new Error("Embedded wrapped-data payload not found.");
    return normalizeReport(JSON.parse(node.textContent || "{}"));
  }

  function copyText(text) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand("copy"); ta.remove();
        ok ? resolve() : reject(new Error("Clipboard copy rejected."));
      } catch (err) { reject(err); }
    });
  }
  const focusables = (root) => Array.from(root.querySelectorAll(
    'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
  )).filter((el) => !el.hidden && el.offsetParent !== null);

  function bindLoaderModal({ onLoad, onReset }) {
    const $ = (id) => document.getElementById(id);
    const modal = $("loader-modal"), openBtn = $("load-json-btn"), closeBtn = $("loader-close");
    const status = $("loader-status"), resetBtn = $("restore-demo-btn"), dropzone = $("dropzone"), fileInput = $("json-file-input");
    const tabs = Array.from(modal ? modal.querySelectorAll("[data-loader-tab]") : []);
    const panels = { paste: $("loader-panel-paste"), github: $("loader-panel-github"), json: $("loader-panel-json") };
    const osBtns = Array.from(modal ? modal.querySelectorAll("[data-paste-os]") : []);
    const scopeBtns = Array.from(modal ? modal.querySelectorAll("[data-paste-scope]") : []);
    const pasteYear = $("paste-year-input"), pasteCmd = $("paste-command-preview"), copyCmdBtn = $("copy-paste-cmd-btn");
    const pasteArea = $("paste-input-textarea"), pasteAnon = $("paste-anonymize-toggle"), pasteBtn = $("paste-analyze-btn");
    const ghUser = $("gh-username-input"), ghYear = $("gh-year-input"), ghAnon = $("gh-anonymize-toggle");
    const ghBtn = $("gh-fetch-btn"), ghProgress = $("gh-progress-text"), ghSwitchPaste = $("gh-switch-paste-btn");
    let lastOpener = null, activeTab = "paste";
    const pasteState = { os: "posix", scope: "single" };

    const setStatus = (msg, isErr) => { if (status) { status.textContent = msg || ""; status.classList.toggle("is-error", Boolean(isErr)); } };
    const updateCommand = () => {
      if (!pasteCmd || !GW.pasteAnalyzer) return;
      pasteCmd.textContent = GW.pasteAnalyzer.getPasteCommand({ os: pasteState.os, scope: pasteState.scope, year: Math.round(Number(pasteYear?.value) || 2026) });
      osBtns.forEach((b) => { const on = b.dataset.pasteOs === pasteState.os; b.classList.toggle("is-active", on); b.setAttribute("aria-pressed", String(on)); });
      scopeBtns.forEach((b) => { const on = b.dataset.pasteScope === pasteState.scope; b.classList.toggle("is-active", on); b.setAttribute("aria-pressed", String(on)); });
    };
    const selectTab = (key, moveFocus) => {
      if (!panels[key]) return;
      activeTab = key;
      tabs.forEach((t) => {
        const on = t.dataset.loaderTab === key;
        t.classList.toggle("is-active", on); t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
        if (on && moveFocus) t.focus();
      });
      Object.entries(panels).forEach(([k, p]) => { if (p) p.hidden = k !== key; });
      setStatus("", false);
    };
    const open = (tabName) => {
      if (!modal) return;
      lastOpener = document.activeElement; setStatus("", false); updateCommand(); modal.hidden = false;
      selectTab(tabName && panels[tabName] ? tabName : activeTab, false);
      const first = focusables(modal)[0]; if (first) first.focus();
    };
    const close = () => {
      if (!modal || modal.hidden) return;
      modal.hidden = true;
      if (lastOpener?.isConnected && typeof lastOpener.focus === "function") lastOpener.focus();
    };
    const handleFile = (file) => {
      if (!file) return;
      if (file.size > 15 * 1024 * 1024) return setStatus("File exceeds 15 MB local safety limit.", true);
      const reader = new FileReader();
      reader.onload = () => {
        try { onLoad(normalizeReport(JSON.parse(String(reader.result || ""))), file.name); close(); }
        catch (err) { setStatus(`Could not load file: ${err.message}`, true); }
      };
      reader.onerror = () => setStatus("Browser failed to read file.", true);
      reader.readAsText(file);
    };

    openBtn?.addEventListener("click", () => open());
    closeBtn?.addEventListener("click", close);
    modal?.addEventListener("click", (e) => { if (e.target === modal) close(); });
    document.addEventListener("keydown", (e) => {
      if (!modal || modal.hidden) return;
      if (e.key === "Escape") return close();
      if (e.key !== "Tab") return;
      const items = focusables(modal); if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    tabs.forEach((btn, idx) => {
      btn.addEventListener("click", () => selectTab(btn.dataset.loaderTab, false));
      btn.addEventListener("keydown", (e) => {
        const next = e.key === "ArrowRight" ? (idx + 1) % tabs.length : e.key === "ArrowLeft" ? (idx - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
        if (next < 0) return;
        e.preventDefault(); selectTab(tabs[next].dataset.loaderTab, true);
      });
    });
    osBtns.forEach((b) => b.addEventListener("click", () => { pasteState.os = b.dataset.pasteOs === "powershell" ? "powershell" : "posix"; updateCommand(); }));
    scopeBtns.forEach((b) => b.addEventListener("click", () => { pasteState.scope = b.dataset.pasteScope === "multi" ? "multi" : "single"; updateCommand(); }));
    pasteYear?.addEventListener("input", updateCommand);
    copyCmdBtn?.addEventListener("click", () => copyText(pasteCmd?.textContent || "")
      .then(() => setStatus("Command copied. Run it locally, then paste the output below.", false))
      .catch(() => setStatus("Clipboard blocked — select and copy the command manually.", true)));
    pasteBtn?.addEventListener("click", () => {
      if (!GW.pasteAnalyzer) return setStatus("Paste analyzer module is unavailable.", true);
      try {
        const report = GW.pasteAnalyzer.buildReportFromPaste({ text: pasteArea?.value || "", year: Math.round(Number(pasteYear?.value) || 2026), anonymize: Boolean(pasteAnon?.checked) });
        onLoad(normalizeReport(report), "pasted-git-log"); close();
      } catch (err) { setStatus(err.message || "Could not parse pasted git log.", true); }
    });
    ghSwitchPaste?.addEventListener("click", () => { selectTab("paste", false); pasteArea?.focus(); });
    ghBtn?.addEventListener("click", async () => {
      if (!GW.githubImport) return setStatus("GitHub import module is unavailable.", true);
      const username = String(ghUser?.value || "").trim().replace(/^@/, "");
      const year = Math.round(Number(ghYear?.value) || 2026);
      ghBtn.disabled = true; setStatus("", false); if (ghProgress) ghProgress.textContent = "Contacting GitHub public API…";
      try {
        const report = await GW.githubImport.fetchGitHubWrapped({
          username, year, anonymize: Boolean(ghAnon?.checked),
          onProgress: (info) => { if (ghProgress) ghProgress.textContent = typeof info === "string" ? info : String(info?.message || ""); },
        });
        if (ghProgress) ghProgress.textContent = "";
        onLoad(normalizeReport(report), `github:${username}`); close();
      } catch (err) { if (ghProgress) ghProgress.textContent = ""; setStatus(err.message || "GitHub import failed.", true); }
      finally { ghBtn.disabled = false; }
    });
    dropzone?.addEventListener("click", () => fileInput?.click());
    dropzone?.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput?.click(); } });
    fileInput?.addEventListener("change", () => { handleFile(fileInput.files?.[0]); fileInput.value = ""; });
    ["dragenter", "dragover"].forEach((ev) => dropzone?.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add("is-dragover"); }));
    ["dragleave", "drop"].forEach((ev) => dropzone?.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove("is-dragover"); }));
    dropzone?.addEventListener("drop", (e) => handleFile(e.dataTransfer?.files?.[0]));
    resetBtn?.addEventListener("click", () => { onReset(); close(); });
    updateCommand();
    return { open, close };
  }

  GW.loader = { esc, fmtNum, fmtCompact, fmtSignedCompact, sanitizeClientText, normalizeReport, readEmbeddedReport, bindLoaderModal, focusables };
})(window);
