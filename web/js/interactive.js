(function initInteractive(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const { esc, fmtNum, fmtCompact, fmtSignedCompact, focusables } = GW.loader;
  const { renderRepoSparkline, renderWorkTypeMix, renderVelocityChart, renderCalendarRibbon } = GW.charts;
  const { renderRepoCards, renderMilestoneItems } = GW.chapters;

  const THEME_KEY = "git-wrapped-theme";
  const WORK_META = [
    { key: "feat", label: "Features", color: "#45bc8d" },
    { key: "fix", label: "Fixes", color: "#d48263" },
    { key: "refactor", label: "Refactors", color: "#dca95d" },
    { key: "test", label: "Tests", color: "#67b7dc" },
    { key: "docs", label: "Docs", color: "#9c8cd4" },
    { key: "chore", label: "Chores", color: "#7f8782" },
  ];

  const SUN_ICON = `<svg class="icon" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4.5" stroke="currentColor" stroke-width="1.7"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
  const MOON_ICON = `<svg class="icon" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.4 14.5A8.5 8.5 0 0 1 9.5 3.6a8.5 8.5 0 1 0 10.9 10.9Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`;

  function getStoredTheme() {
    try {
      const saved = global.localStorage && global.localStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch { /* ignore storage restrictions */ }
    return "dark";
  }

  function applyTheme(theme, btn) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    const tcMeta = document.getElementById("theme-color-meta");
    if (tcMeta) tcMeta.setAttribute("content", next === "light" ? "#f6f2e8" : "#0c0f0e");
    try {
      if (global.localStorage) global.localStorage.setItem(THEME_KEY, next);
    } catch { /* ignore */ }
    if (btn) {
      btn.setAttribute("aria-pressed", String(next === "light"));
      btn.setAttribute("aria-label", next === "light" ? "Switch to Obsidian Dark theme" : "Switch to Editorial Light theme");
      btn.title = next === "light" ? "Switch to Obsidian Dark" : "Switch to Editorial Light";
      const sun = btn.querySelector(".icon-sun");
      const moon = btn.querySelector(".icon-moon");
      if (sun && moon) {
        sun.toggleAttribute("hidden", next !== "dark");
        moon.toggleAttribute("hidden", next === "dark");
      } else {
        btn.innerHTML = next === "light" ? MOON_ICON : SUN_ICON;
      }
    }
    return next;
  }

  function initThemeToggle(btn, onThemeChange) {
    const initial = applyTheme(getStoredTheme(), btn);
    if (btn) {
      btn.addEventListener("click", () => {
        const cur = document.documentElement.dataset.theme === "light" ? "light" : "dark";
        const next = applyTheme(cur === "light" ? "dark" : "light", btn);
        if (typeof onThemeChange === "function") onThemeChange(next);
      });
    }
    return initial;
  }

  function animateKpis(root) {
    if (!root) return;
    const nodes = root.querySelectorAll("[data-count-target]");
    if (!nodes.length) return;
    const reduced = global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      nodes.forEach((el) => {
        const target = Number(el.getAttribute("data-count-target")) || 0;
        const suffix = el.getAttribute("data-count-suffix") || "";
        el.textContent = `${fmtNum(target)}${suffix}`;
      });
      return;
    }

    const duration = 650;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      nodes.forEach((el) => {
        const target = Number(el.getAttribute("data-count-target")) || 0;
        const suffix = el.getAttribute("data-count-suffix") || "";
        el.textContent = `${fmtNum(Math.round(target * eased))}${suffix}`;
      });
      if (t < 1) global.requestAnimationFrame(tick);
    };
    global.requestAnimationFrame(tick);
  }

  function renderMonthDetail(report, idx) {
    const strip = document.getElementById("month-detail-strip");
    if (!strip) return;
    const m = report.monthly[idx];
    if (!m) {
      strip.innerHTML = `<span><strong>Tip:</strong> Select any month bar above to reveal top repo, line churn, and highlight.</span>`;
      return;
    }
    const prev = report.yoy && Array.isArray(report.yoy.monthlyPrev) ? report.yoy.monthlyPrev[idx] : null;
    const prevTxt = prev !== null ? ` · ${report.yoy.prevYear}: ${fmtNum(prev)}` : "";
    strip.innerHTML = `
      <div><strong>${esc(m.label)} ${esc(report.meta.year)}</strong> · <span class="tabular">${fmtNum(m.commits)} commits · ${fmtNum(m.activeDays)} active days</span>` +
      `${m.topRepo ? ` · Top: <span class="mono">${esc(m.topRepo)}</span>` : ""}` +
      `<div class="detail-strip-meta">${m.highlight ? esc(m.highlight) : `+${fmtCompact(m.additions)} / -${fmtCompact(m.deletions)} lines`}${esc(prevTxt)}</div></div>
      <span class="mono" style="color:var(--emerald-bright)">${fmtSignedCompact(m.additions - m.deletions)} net</span>
    `;
  }

  function wireVelocityDrilldown(stage, report, uiState, onGotoDate) {
    const yoyBtn = document.getElementById("yoy-toggle");
    const slot = document.getElementById("velocity-chart-slot");

    const selectMonth = (idx) => {
      uiState.selectedMonth = uiState.selectedMonth === idx ? null : idx;
      if (slot) {
        slot.querySelectorAll(".vel-bar-group").forEach((g) => {
          const gi = Number(g.getAttribute("data-month-idx"));
          const on = gi === uiState.selectedMonth;
          g.classList.toggle("is-selected", on);
          g.setAttribute("aria-pressed", String(on));
        });
      }
      renderMonthDetail(report, uiState.selectedMonth);
    };

    if (slot) {
      slot.addEventListener("click", (e) => {
        const g = e.target.closest("[data-month-idx]");
        if (!g) return;
        const idx = Number.parseInt(g.getAttribute("data-month-idx"), 10);
        if (Number.isFinite(idx)) selectMonth(idx);
      });
      slot.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const g = e.target.closest("[data-month-idx]");
        if (!g) return;
        e.preventDefault();
        const idx = Number.parseInt(g.getAttribute("data-month-idx"), 10);
        if (Number.isFinite(idx)) selectMonth(idx);
      });
    }

    if (yoyBtn && report.yoy) {
      yoyBtn.addEventListener("click", () => {
        uiState.showYoy = !uiState.showYoy;
        yoyBtn.setAttribute("aria-pressed", String(uiState.showYoy));
        if (slot) slot.innerHTML = renderVelocityChart(report.monthly, report.yoy, uiState.showYoy, uiState.selectedMonth);
        renderMonthDetail(report, uiState.selectedMonth);
      });
    }

    stage.querySelectorAll("[data-goto-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const date = btn.getAttribute("data-goto-date");
        if (date && typeof onGotoDate === "function") onGotoDate(date);
      });
    });

    if (uiState.selectedMonth !== null && uiState.selectedMonth !== undefined) {
      renderMonthDetail(report, uiState.selectedMonth);
    }
  }

  function renderDayDetail(report, date) {
    const strip = document.getElementById("day-detail-strip");
    if (!strip) return;
    if (!date) {
      strip.innerHTML = `<span><strong>Tip:</strong> Click any active day square to see repos touched and line deltas.</span>`;
      return;
    }
    const count = report.calendar[date] || 0;
    const det = (report.calendarDetails && report.calendarDetails[date]) ||
      (report.biggestDays || []).find((d) => d.date === date) || null;
    if (!count && !det) {
      strip.innerHTML = `<span><strong>${esc(date)}</strong> · No commits recorded on this day.</span>`;
      return;
    }
    const repos = det && Array.isArray(det.repos) && det.repos.length ? det.repos.join(", ") : "";
    strip.innerHTML = `
      <div><strong>${esc(date)}</strong> · <span class="tabular">${fmtNum(det?.commits || count)} commit${(det?.commits || count) === 1 ? "" : "s"}</span>` +
      `${repos ? ` · <span class="mono">${esc(repos)}</span>` : ""}` +
      `${det?.highlight ? `<div class="detail-strip-meta">${esc(det.highlight)}</div>` : ""}</div>
      ${det ? `<span class="mono" style="color:var(--emerald-bright)">+${fmtCompact(det.additions || 0)} / -${fmtCompact(det.deletions || 0)}</span>` : ""}
    `;
  }

  function wireCalendarDrilldown(stage, report, uiState) {
    const slot = document.getElementById("calendar-chart-slot");
    const selectDate = (date) => {
      uiState.selectedDate = date;
      if (slot) {
        slot.querySelectorAll("[data-cal-date]").forEach((el) => {
          el.classList.toggle("is-selected", el.getAttribute("data-cal-date") === date);
        });
      }
      renderDayDetail(report, date);
    };

    if (slot) {
      slot.addEventListener("click", (e) => {
        const cell = e.target.closest("[data-cal-date]");
        if (!cell) return;
        selectDate(cell.getAttribute("data-cal-date"));
      });
      slot.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const cell = e.target.closest("[data-cal-date]");
        if (!cell) return;
        e.preventDefault();
        selectDate(cell.getAttribute("data-cal-date"));
      });
    }

    if (uiState.selectedDate) renderDayDetail(report, uiState.selectedDate);
    return { selectDate, refreshCalendar: () => {
      if (slot) slot.innerHTML = renderCalendarRibbon(report.calendar, report.meta.year, uiState.selectedDate);
      renderDayDetail(report, uiState.selectedDate);
    } };
  }

  let drawerOpener = null;
  let drawerKeyHandler = null;

  function buildRepoWorkTypes(repo, report) {
    const src = repo.workTypes && typeof repo.workTypes === "object" && !Array.isArray(repo.workTypes)
      ? repo.workTypes : null;
    if (!src) return [];
    const total = Math.max(1, WORK_META.reduce((s, w) => s + (Number(src[w.key]) || 0), 0));
    const colorMap = Object.fromEntries((report.workTypes || []).map((w) => [w.key, w.color]));
    return WORK_META.map((w) => {
      const count = Math.max(0, Number(src[w.key]) || 0);
      return { key: w.key, label: w.label, color: colorMap[w.key] || w.color, count, pct: (count / total) * 100 };
    });
  }

  function closeRepoDrawer() {
    const drawer = document.getElementById("repo-drawer");
    if (!drawer || drawer.hidden) return;
    drawer.hidden = true;
    const tip = document.getElementById("floating-tooltip");
    if (tip) tip.hidden = true;
    if (drawerKeyHandler) {
      document.removeEventListener("keydown", drawerKeyHandler);
      drawerKeyHandler = null;
    }
    if (drawerOpener?.isConnected && typeof drawerOpener.focus === "function") {
      drawerOpener.focus();
    }
    drawerOpener = null;
  }

  function openRepoDrawer(repo, report) {
    const drawer = document.getElementById("repo-drawer");
    const panel = document.getElementById("repo-drawer-panel");
    if (!drawer || !panel || !repo) return;
    drawerOpener = document.activeElement;

    const wt = buildRepoWorkTypes(repo, report);
    const span = repo.firstCommitDate && repo.lastCommitDate
      ? `${repo.firstCommitDate} → ${repo.lastCommitDate}`
      : "Dates unavailable";
    const tags = Array.isArray(repo.tags) ? repo.tags : [];
    const highlights = Array.isArray(repo.topHighlights) ? repo.topHighlights : [];

    panel.innerHTML = `
      <div class="drawer-header">
        <div>
          <p class="eyebrow" style="margin-bottom:4px">Repository Deep Dive</p>
          <h2 class="drawer-title" id="repo-drawer-title">${esc(repo.name)}</h2>
          <p class="panel-sub" style="margin:4px 0 0">${esc(span)} · ${esc(repo.topLanguage)}</p>
        </div>
        <button type="button" class="btn-icon-only drawer-close" id="repo-drawer-close" aria-label="Close repository details">&times;</button>
      </div>
      <div class="drawer-kpis">
        <div class="kpi-card"><div class="kpi-label">Commits</div><div class="kpi-value tabular">${fmtNum(repo.commits)}</div><div class="kpi-sub">${repo.sharePct.toFixed(1)}% share</div></div>
        <div class="kpi-card"><div class="kpi-label">Active Days</div><div class="kpi-value tabular">${fmtNum(repo.activeDays)}</div><div class="kpi-sub">${fmtNum(repo.releaseTags)} release tag${repo.releaseTags === 1 ? "" : "s"}</div></div>
        <div class="kpi-card"><div class="kpi-label">Added</div><div class="kpi-value tabular delta-pos">+${fmtCompact(repo.additions)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Deleted</div><div class="kpi-value tabular delta-neg">-${fmtCompact(repo.deletions)}</div></div>
      </div>
      <div><h3 class="drawer-section-title">Monthly Activity</h3>${renderRepoSparkline(repo.monthly, "#45bc8d")}</div>
      ${wt.some((w) => w.count > 0) ? `<div><h3 class="drawer-section-title">Work-Type Mix</h3>${renderWorkTypeMix(wt)}</div>` : ""}
      ${tags.length ? `<div><h3 class="drawer-section-title">Release Tags</h3><ul class="drawer-list">${tags.map((t) =>
        `<li><strong class="mono" style="color:var(--brass-bright)">${esc(t.name)}</strong> · ${esc(t.date)}${t.detail ? ` — ${esc(t.detail)}` : ""}</li>`
      ).join("")}</ul></div>` : ""}
      ${highlights.length ? `<div><h3 class="drawer-section-title">Highlights</h3><ul class="drawer-list">${highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}
    `;

    drawer.hidden = false;
    const closeBtn = document.getElementById("repo-drawer-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", closeRepoDrawer);
      closeBtn.focus();
    }
    drawer.onclick = (e) => {
      if (e.target === drawer) closeRepoDrawer();
    };
    drawerKeyHandler = (e) => {
      if (e.key === "Escape") { e.preventDefault(); closeRepoDrawer(); return; }
      if (e.key !== "Tab" || typeof focusables !== "function") return;
      const items = focusables(drawer);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (!items.includes(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", drawerKeyHandler);
  }

  function wireReposPanel(stage, report, uiState) {
    const search = document.getElementById("repo-search");
    const sort = document.getElementById("repo-sort");
    const grid = document.getElementById("repo-grid");
    if (!grid) return;

    const applyFilter = () => {
      const q = (uiState.repoQuery || "").trim().toLowerCase();
      const sortKey = uiState.repoSort || "commits";
      const list = (report.repos || []).filter((r) => {
        if (!q) return true;
        return r.name.toLowerCase().includes(q) || (r.topLanguage || "").toLowerCase().includes(q);
      });
      list.sort((a, b) => {
        if (sortKey === "lines") return (b.additions + b.deletions) - (a.additions + a.deletions);
        if (sortKey === "activeDays") return b.activeDays - a.activeDays;
        if (sortKey === "tags") return b.releaseTags - a.releaseTags || b.commits - a.commits;
        return b.commits - a.commits;
      });
      grid.innerHTML = renderRepoCards(list);
    };

    if (search) {
      search.addEventListener("input", () => {
        uiState.repoQuery = search.value;
        applyFilter();
      });
    }
    if (sort) {
      sort.addEventListener("change", () => {
        uiState.repoSort = sort.value;
        applyFilter();
      });
    }
    grid.addEventListener("click", (e) => {
      const card = e.target.closest("[data-repo-name]");
      if (!card) return;
      const name = card.getAttribute("data-repo-name");
      const repo = (report.repos || []).find((r) => r.name === name);
      if (repo) openRepoDrawer(repo, report);
    });
    applyFilter();
  }

  function wireMilestoneFilters(stage, report, uiState) {
    const list = document.getElementById("milestone-list");
    const tabs = stage.querySelectorAll("[data-milestone-filter]");
    if (!list || !tabs.length) return;
    tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        const filter = btn.getAttribute("data-milestone-filter") || "all";
        uiState.milestoneFilter = filter;
        tabs.forEach((t) => {
          const active = t === btn;
          t.classList.toggle("is-active", active);
          t.setAttribute("aria-pressed", String(active));
        });
        list.innerHTML = renderMilestoneItems(report.milestones, filter);
      });
    });
  }

  GW.interactive = {
    animateKpis,
    initThemeToggle,
    applyTheme,
    getStoredTheme,
    wireVelocityDrilldown,
    wireCalendarDrilldown,
    wireReposPanel,
    openRepoDrawer,
    closeRepoDrawer,
    wireMilestoneFilters,
  };
})(window);
