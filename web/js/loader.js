(function initLoader(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtNum(n) {
    const num = Number(n) || 0;
    return Math.round(num).toLocaleString("en-US");
  }

  function fmtCompact(n) {
    const num = Number(n) || 0;
    const abs = Math.abs(num);
    if (abs >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `${(num / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
    return String(Math.round(num));
  }

  function fmtSignedCompact(n) {
    const num = Number(n) || 0;
    return num > 0 ? `+${fmtCompact(num)}` : fmtCompact(num);
  }

  function isPlainObject(v) {
    return Boolean(v) && typeof v === "object" && !Array.isArray(v);
  }

  function sanitizeText(v, maxLen = 140) {
    return String(v ?? "")
      .replace(/[\x00-\x1f\x7f]/g, " ")
      .trim()
      .slice(0, maxLen);
  }

  function normalizeReport(raw) {
    if (!isPlainObject(raw)) {
      throw new Error("Expected a JSON object matching the wrapped.json schema.");
    }
    if (!isPlainObject(raw.totals) || !Array.isArray(raw.monthly)) {
      throw new Error("Missing required 'totals' or 'monthly' fields in wrapped.json.");
    }

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthly = months.map((label, idx) => {
      const m = raw.monthly[idx] || {};
      return {
        month: idx + 1,
        label: sanitizeText(m.label || label, 8),
        commits: Math.max(0, Number(m.commits) || 0),
        additions: Math.max(0, Number(m.additions) || 0),
        deletions: Math.max(0, Number(m.deletions) || 0),
        activeDays: Math.max(0, Number(m.activeDays) || 0),
      };
    });

    const heatmap = Array.from({ length: 7 }, (_, wd) => {
      const row = Array.isArray(raw.heatmap) && Array.isArray(raw.heatmap[wd]) ? raw.heatmap[wd] : [];
      return Array.from({ length: 24 }, (__, hr) => Math.max(0, Number(row[hr]) || 0));
    });

    let heatmapMax = Number(raw.heatmapMax) || 0;
    if (!heatmapMax) {
      for (const row of heatmap) {
        for (const v of row) {
          if (v > heatmapMax) heatmapMax = v;
        }
      }
    }

    const calendar = {};
    if (isPlainObject(raw.calendar)) {
      for (const [k, v] of Object.entries(raw.calendar)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k)) calendar[k] = Math.max(0, Number(v) || 0);
      }
    }

    const meta = isPlainObject(raw.meta) ? raw.meta : {};
    const streaks = isPlainObject(raw.streaks) ? raw.streaks : {};
    const archetype = isPlainObject(raw.archetype) ? raw.archetype : {};

    return {
      meta: {
        schemaVersion: sanitizeText(meta.schemaVersion || "1.0.0", 16),
        generatedAt: sanitizeText(meta.generatedAt || "", 40),
        year: Number(meta.year) || 2026,
        title: sanitizeText(meta.title || `Git Wrapped ${Number(meta.year) || 2026}`, 80),
        handle: sanitizeText(meta.handle || "@builder", 40),
        authorScope: sanitizeText(meta.authorScope || "Local report", 80),
        timezone: sanitizeText(meta.timezone || "UTC", 64),
        anonymized: Boolean(meta.anonymized),
        sourceMode: meta.sourceMode === "demo" ? "demo" : "local",
        repoCount: Math.max(0, Number(meta.repoCount) || (Array.isArray(raw.repos) ? raw.repos.length : 0)),
      },
      totals: {
        commits: Math.max(0, Number(raw.totals.commits) || 0),
        activeDays: Math.max(0, Number(raw.totals.activeDays) || 0),
        repos: Math.max(0, Number(raw.totals.repos) || 0),
        additions: Math.max(0, Number(raw.totals.additions) || 0),
        deletions: Math.max(0, Number(raw.totals.deletions) || 0),
        netLines: Number(raw.totals.netLines) || 0,
        netFilesChanged: Math.max(0, Number(raw.totals.netFilesChanged) || 0),
        releaseTags: Math.max(0, Number(raw.totals.releaseTags) || 0),
        avgCommitsPerActiveDay: Math.max(0, Number(raw.totals.avgCommitsPerActiveDay) || 0),
        peakHour: sanitizeText(raw.totals.peakHour || "00", 4),
        peakWeekday: sanitizeText(raw.totals.peakWeekday || "Mon", 10),
      },
      monthly,
      heatmap,
      heatmapMax,
      calendar,
      streaks: {
        longest: Math.max(0, Number(streaks.longest) || 0),
        longestStart: streaks.longestStart ? sanitizeText(streaks.longestStart, 12) : null,
        longestEnd: streaks.longestEnd ? sanitizeText(streaks.longestEnd, 12) : null,
        current: Math.max(0, Number(streaks.current) || 0),
        currentStart: streaks.currentStart ? sanitizeText(streaks.currentStart, 12) : null,
        currentEnd: streaks.currentEnd ? sanitizeText(streaks.currentEnd, 12) : null,
        activeDays: Math.max(0, Number(streaks.activeDays) || 0),
        longestGapDays: Math.max(0, Number(streaks.longestGapDays) || 0),
      },
      languages: (Array.isArray(raw.languages) ? raw.languages : []).slice(0, 10).map((l) => ({
        name: sanitizeText(l.name || "Other", 24),
        color: /^#[0-9a-fA-F]{6}$/.test(String(l.color || "")) ? l.color : "#dca95d",
        lines: Math.max(0, Number(l.lines) || 0),
        touches: Math.max(0, Number(l.touches) || 0),
        sharePct: Math.max(0, Number(l.sharePct) || 0),
      })),
      workTypes: (Array.isArray(raw.workTypes) ? raw.workTypes : []).slice(0, 8).map((w) => ({
        key: sanitizeText(w.key || "chore", 16),
        label: sanitizeText(w.label || "Chores", 24),
        color: /^#[0-9a-fA-F]{6}$/.test(String(w.color || "")) ? w.color : "#6f7772",
        count: Math.max(0, Number(w.count) || 0),
        pct: Math.max(0, Number(w.pct) || 0),
      })),
      repos: (Array.isArray(raw.repos) ? raw.repos : []).slice(0, 30).map((r) => ({
        name: sanitizeText(r.name || "repository", 64),
        commits: Math.max(0, Number(r.commits) || 0),
        sharePct: Math.max(0, Number(r.sharePct) || 0),
        additions: Math.max(0, Number(r.additions) || 0),
        deletions: Math.max(0, Number(r.deletions) || 0),
        activeDays: Math.max(0, Number(r.activeDays) || 0),
        topLanguage: sanitizeText(r.topLanguage || "Mixed", 24),
        releaseTags: Math.max(0, Number(r.releaseTags) || 0),
        monthly: Array.from({ length: 12 }, (_, i) => Math.max(0, Number(r.monthly?.[i]) || 0)),
      })),
      biggestDays: (Array.isArray(raw.biggestDays) ? raw.biggestDays : []).slice(0, 8).map((d) => ({
        date: sanitizeText(d.date || "", 12),
        commits: Math.max(0, Number(d.commits) || 0),
        additions: Math.max(0, Number(d.additions) || 0),
        deletions: Math.max(0, Number(d.deletions) || 0),
        repos: (Array.isArray(d.repos) ? d.repos : []).slice(0, 6).map((n) => sanitizeText(n, 48)),
        highlight: sanitizeText(d.highlight || "", 110),
      })),
      milestones: (Array.isArray(raw.milestones) ? raw.milestones : []).slice(0, 14).map((m) => ({
        type: m.type === "burst" ? "burst" : "tag",
        date: sanitizeText(m.date || "", 12),
        repo: sanitizeText(m.repo || "", 48),
        title: sanitizeText(m.title || "", 64),
        detail: sanitizeText(m.detail || "", 120),
      })),
      archetype: {
        id: sanitizeText(archetype.id || "steady-craftsperson", 32),
        name: sanitizeText(archetype.name || "Steady Craftsperson", 40),
        tagline: sanitizeText(archetype.tagline || "Consistent craft, commit by commit.", 120),
        color: /^#[0-9a-fA-F]{6}$/.test(String(archetype.color || "")) ? archetype.color : "#dca95d",
        rationale: sanitizeText(archetype.rationale || "Calculated from your local commit rhythm and work mix.", 220),
        traits: (Array.isArray(archetype.traits) ? archetype.traits : []).slice(0, 5).map((t) => sanitizeText(t, 40)),
        scores: (Array.isArray(archetype.scores) ? archetype.scores : []).slice(0, 6).map((s) => ({
          id: sanitizeText(s.id || "", 32),
          name: sanitizeText(s.name || "", 32),
          score: Math.max(0, Math.min(100, Number(s.score) || 0)),
          color: /^#[0-9a-fA-F]{6}$/.test(String(s.color || "")) ? s.color : "#dca95d",
        })),
      },
    };
  }

  function readEmbeddedReport() {
    const node = document.getElementById("wrapped-data");
    if (!node) throw new Error("Embedded wrapped-data payload not found.");
    return normalizeReport(JSON.parse(node.textContent || "{}"));
  }

  function bindLoaderModal({ onLoad, onReset }) {
    const modal = document.getElementById("loader-modal");
    const openBtn = document.getElementById("load-json-btn");
    const closeBtn = document.getElementById("loader-close");
    const dropzone = document.getElementById("dropzone");
    const fileInput = document.getElementById("json-file-input");
    const status = document.getElementById("loader-status");
    const resetBtn = document.getElementById("restore-demo-btn");

    const setStatus = (msg, isErr) => {
      status.textContent = msg || "";
      status.classList.toggle("is-error", Boolean(isErr));
    };

    const open = () => {
      setStatus("", false);
      modal.hidden = false;
      dropzone.focus();
    };
    const close = () => {
      modal.hidden = true;
    };

    const handleFile = (file) => {
      if (!file) return;
      if (file.size > 15 * 1024 * 1024) {
        setStatus("File exceeds 15 MB local safety limit.", true);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ""));
          const normalized = normalizeReport(parsed);
          onLoad(normalized, file.name);
          close();
        } catch (err) {
          setStatus(`Could not load file: ${err.message}`, true);
        }
      };
      reader.onerror = () => setStatus("Browser failed to read file.", true);
      reader.readAsText(file);
    };

    openBtn.addEventListener("click", open);
    closeBtn.addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) close();
    });

    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    });
    fileInput.addEventListener("change", () => {
      handleFile(fileInput.files?.[0]);
      fileInput.value = "";
    });

    ["dragenter", "dragover"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove("is-dragover");
      });
    });
    dropzone.addEventListener("drop", (e) => {
      handleFile(e.dataTransfer?.files?.[0]);
    });

    resetBtn.addEventListener("click", () => {
      onReset();
      close();
    });

    return { open, close };
  }

  GW.loader = { esc, fmtNum, fmtCompact, fmtSignedCompact, normalizeReport, readEmbeddedReport, bindLoaderModal };
})(window);
