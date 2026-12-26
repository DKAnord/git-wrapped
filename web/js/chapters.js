(function initChapters(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const { esc, fmtNum, fmtCompact, fmtSignedCompact } = GW.loader;
  const {
    renderVelocityChart,
    renderHeatmap,
    renderCalendarRibbon,
    renderLanguageBars,
    renderWorkTypeMix,
    renderCommitSizeBars,
    renderScopePills,
    renderRepoSparkline,
    renderArchetypeRadar,
    renderArchetypeScores,
  } = GW.charts;

  const CHAPTER_META = [
    { id: "cover", num: "01", short: "Cover", title: "Opening Cover" },
    { id: "velocity", num: "02", short: "Velocity", title: "Velocity & Momentum" },
    { id: "rhythm", num: "03", short: "Rhythm", title: "Shipping Rhythm" },
    { id: "craft", num: "04", short: "Craft", title: "Languages & Craft" },
    { id: "repos", num: "05", short: "Repos", title: "Portfolio Breakdown" },
    { id: "identity", num: "06", short: "Identity", title: "Archetype & Milestones" },
    { id: "share", num: "07", short: "Share", title: "Share Card Studio" },
  ];

  function chapterHeader(num, label, title, lead) {
    return `<header class="chapter-head"><p class="eyebrow">${esc(num)} · ${esc(label)}</p>` +
      `<h2 class="chapter-title">${esc(title)}</h2><p class="chapter-lead">${esc(lead)}</p></header>`;
  }

  function formatDeltaPill(val, suffix = "%") {
    const n = Number(val);
    if (!Number.isFinite(n)) return "";
    if (n > 0) return `<span class="delta-pill delta-up">+${n}${esc(suffix)}</span>`;
    if (n < 0) return `<span class="delta-pill delta-down">${n}${esc(suffix)}</span>`;
    return `<span class="delta-pill delta-flat">0${esc(suffix)}</span>`;
  }

  function sourceBadge(mode) {
    if (mode === "demo") return `<span class="badge badge-brass">Synthetic Demo · Zero Real Repos</span>`;
    if (mode === "paste") return `<span class="badge badge-emerald">Pasted Git Log · Local Browser</span>`;
    if (mode === "github") return `<span class="badge badge-emerald">Public GitHub Import · Client-Side</span>`;
    return `<span class="badge badge-emerald">Local Offline Report</span>`;
  }

  function renderCover(report) {
    const { meta, totals, streaks, archetype, yoy } = report;
    const warnings = Array.isArray(meta.warnings) ? meta.warnings : [];
    const warningHtml = warnings.length
      ? `<div class="warning-banner" role="note"><span><strong>Notice:</strong> ${esc(warnings[0])}${warnings.length > 1 ? ` (+${warnings.length - 1} more)` : ""}</span></div>`
      : "";
    const kpis = [
      ["Commits", totals.commits, "", `${totals.avgCommitsPerActiveDay} avg / active day`, yoy ? formatDeltaPill(yoy.commitsDeltaPct, "%") : ""],
      ["Active Days", totals.activeDays, "", `Peak ${esc(totals.peakWeekday)} at ${esc(totals.peakHour)}:00`, yoy ? formatDeltaPill(yoy.activeDaysDeltaPct, "%") : ""],
      ["Repositories", totals.repos, "", `${fmtNum(totals.releaseTags)} release tags shipped`, yoy ? formatDeltaPill(yoy.reposDelta, "") : ""],
      ["Longest Streak", streaks.longest, "d", streaks.longestStart ? `${esc(streaks.longestStart)} → ${esc(streaks.longestEnd)}` : "No streak yet", yoy ? formatDeltaPill(yoy.streakDelta, "d") : ""],
    ].map(([lbl, val, suf, sub, pill]) => `<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">${lbl}</span>${pill}</div>` +
      `<div class="kpi-value tabular" data-count-target="${val}" data-count-suffix="${suf}">${fmtNum(val)}${suf}</div><div class="kpi-sub">${sub}</div></div>`).join("");
    return `<section class="chapter" id="chapter-cover" data-chapter="0" aria-label="Opening Cover">${warningHtml}<div class="hero-panel">` +
      `<p class="eyebrow">01 · Year in Commits · ${esc(meta.year)}</p>` +
      `<h1 class="hero-title">${esc(meta.handle)}'s <span class="hero-accent">${esc(meta.year)}</span> Wrapped</h1>` +
      `<div class="hero-meta-row">${sourceBadge(meta.sourceMode)}${meta.anonymized ? `<span class="badge badge-emerald">Anonymized Repo Names</span>` : ""}` +
      `<span class="badge">${esc(meta.authorScope)}</span><span class="badge">TZ: ${esc(meta.timezone)}</span><span class="badge badge-brass">${esc(archetype.name)}</span></div>` +
      `<div class="kpi-grid">${kpis}</div>` +
      `<div class="hero-actions no-print"><button type="button" class="btn-pill" data-open-loader="true">Try Your Own Repos</button>` +
      `<button type="button" class="btn-pill btn-pill-secondary" data-goto="1">Start Story &rarr;</button>` +
      `<button type="button" class="btn-pill btn-pill-secondary" data-goto="6">Jump to Share Studio</button></div></div></section>`;
  }

  function renderVelocity(report, ui) {
    const peak = report.monthly.reduce((b, m) => (m.commits > b.commits ? m : b), report.monthly[0]);
    const yoy = report.yoy;
    const yoyStrip = yoy ? `<div class="yoy-strip">${[
      [`vs ${esc(yoy.prevYear)} Commits`, formatDeltaPill(yoy.commitsDeltaPct, "%"), `${fmtNum(yoy.prevCommits)} &rarr; ${fmtNum(report.totals.commits)}`, "Year-over-year volume"],
      ["Active Days", formatDeltaPill(yoy.activeDaysDeltaPct, "%"), `${fmtNum(yoy.prevActiveDays)} &rarr; ${fmtNum(report.totals.activeDays)}`, "Consistency delta"],
      ["Repos", formatDeltaPill(yoy.reposDelta, ""), `${fmtNum(yoy.prevRepos)} &rarr; ${fmtNum(report.totals.repos)}`, "Portfolio span"],
      ["Longest Streak", formatDeltaPill(yoy.streakDelta, "d"), `${fmtNum(yoy.prevLongestStreak)}d &rarr; ${fmtNum(report.streaks.longest)}d`, "Peak run comparison"],
    ].map(([lbl, pill, val, sub]) => `<div class="yoy-box"><div class="yoy-box-top"><span class="kpi-label">${lbl}</span>${pill}</div><div class="yoy-val tabular">${val}</div><div class="yoy-sub">${sub}</div></div>`).join("")}</div>` : "";
    const dayRows = report.biggestDays.length
      ? report.biggestDays.map((d) => `<button type="button" class="day-row" data-goto-date="${esc(d.date)}">` +
          `<span class="day-date">${esc(d.date)}</span><span class="day-note" title="${esc(d.highlight)}">${esc(d.highlight || d.repos.join(", "))}</span>` +
          `<span class="day-count tabular">${fmtNum(d.commits)} commits</span></button>`).join("")
      : `<p class="panel-sub">No active shipping days recorded.</p>`;
    return `<section class="chapter" id="chapter-velocity" data-chapter="1" aria-label="Velocity and Momentum">` +
      chapterHeader("02", "Velocity & Momentum", `Peak output landed in ${peak.label}`, `${fmtNum(report.totals.commits)} commits moved +${fmtCompact(report.totals.additions)} / -${fmtCompact(report.totals.deletions)} lines (${fmtSignedCompact(report.totals.netLines)} net) across ${fmtNum(report.totals.netFilesChanged)} file edits.`) +
      `${yoyStrip}<div class="grid-asymmetric"><div class="panel"><div class="panel-head-row"><div><h3 class="panel-title">Monthly Commit Velocity</h3>` +
      `<p class="panel-sub" style="margin:0">Click or focus any bar to inspect that month's breakdown.</p></div>` +
      `${yoy ? `<button type="button" class="btn-topbar no-print" id="yoy-toggle" aria-pressed="${ui.showYoy ? "true" : "false"}">Compare ${esc(yoy.prevYear)}</button>` : ""}</div>` +
      `<div id="velocity-chart-slot">${renderVelocityChart(report.monthly, yoy, ui.showYoy, ui.selectedMonth)}</div>` +
      `<div id="month-detail-strip" class="detail-strip" aria-live="polite"><span><strong>Tip:</strong> Select any month bar above to reveal top repo, line churn, and highlight.</span></div></div>` +
      `<div class="panel"><h3 class="panel-title">Biggest Shipping Days</h3><p class="panel-sub">Click a date to jump to its details on the Rhythm calendar.</p><div class="day-list">${dayRows}</div></div></div></section>`;
  }

  function renderRhythm(report, ui) {
    const { streaks, totals, heatmap, heatmapMax, calendar, meta } = report;
    const weekendPct = Math.round(Number(totals.weekendPct) || 0);
    const latePct = Math.round(Number(totals.lateNightPct) || 0);
    return `
      <section class="chapter" id="chapter-rhythm" data-chapter="2" aria-label="Shipping Rhythm">
        ${chapterHeader(
          "03",
          "Shipping Rhythm",
          `${totals.peakWeekday}s around ${totals.peakHour}:00 were your zone`,
          `Rendered in ${meta.timezone}. ${weekendPct}% weekend commits · ${latePct}% late-night focus (21:00–03:59).`
        )}
        <div class="panel" style="margin-bottom:16px">
          <h3 class="panel-title">7 × 24 Day × Hour Commit Heatmap</h3>
          <p class="panel-sub">Monday–Sunday across local hours 00–23.</p>
          ${renderHeatmap(heatmap, heatmapMax)}
        </div>
        <div class="panel">
          <div class="streak-strip">
            <div class="streak-box"><div class="streak-num tabular">${streaks.longest}d</div><div class="streak-lbl">Longest Streak</div></div>
            <div class="streak-box"><div class="streak-num tabular">${streaks.current}d</div><div class="streak-lbl">Latest Run${streaks.currentEnd ? ` · ${esc(streaks.currentEnd)}` : ""}</div></div>
            <div class="streak-box"><div class="streak-num tabular">${streaks.longestGapDays}d</div><div class="streak-lbl">Longest Rest Gap</div></div>
            <div class="streak-box"><div class="streak-num tabular">${weekendPct}%</div><div class="streak-lbl">Weekend Share</div></div>
          </div>
          <h3 class="panel-title">${esc(meta.year)} Contribution Calendar</h3>
          <p class="panel-sub">Hover or click any square to inspect that day's activity.</p>
          <div id="calendar-chart-slot">${renderCalendarRibbon(calendar, meta.year, ui.selectedDate)}</div>
          <div id="day-detail-strip" class="detail-strip" aria-live="polite">
            <span><strong>Tip:</strong> Click any active day square to see repos touched and line deltas.</span>
          </div>
        </div>
      </section>
    `;
  }

  function renderCraft(report) {
    const { totals } = report;
    const topLang = report.languages[0];
    const leadText = topLang
      ? `${topLang.name} led with ${topLang.sharePct.toFixed(1)}% share while your commit messages reveal how you balance features, fixes, and discipline.`
      : "Language breakdown, work-type mix, commit hygiene, and scoped conventions.";

    return `
      <section class="chapter" id="chapter-craft" data-chapter="3" aria-label="Languages and Craft">
        ${chapterHeader("04", "Languages & Craft", "Where your keystrokes went", leadText)}
        <div class="grid-2">
          <div class="panel">
            <h3 class="panel-title">Top Languages</h3>
            <p class="panel-sub">Ranked from file extensions inside line-delta stats.</p>
            ${renderLanguageBars(report.languages)}
          </div>
          <div class="panel">
            <h3 class="panel-title">Work-Type Mix</h3>
            <p class="panel-sub">Classified from Conventional Commit prefixes and action keywords.</p>
            ${renderWorkTypeMix(report.workTypes)}
          </div>
          <div class="panel">
            <h3 class="panel-title">Commit Size Hygiene</h3>
            <p class="panel-sub">Lines changed per commit (additions + deletions).</p>
            <div class="hygiene-kpis">
              <div class="hygiene-box"><div class="hygiene-num tabular">${fmtNum(totals.medianCommitLines || 0)}L</div><div class="hygiene-lbl">Median Size</div></div>
              <div class="hygiene-box"><div class="hygiene-num tabular">${Math.round(Number(totals.atomicCommitPct) || 0)}%</div><div class="hygiene-lbl">Atomic (&le;50L)</div></div>
              <div class="hygiene-box"><div class="hygiene-num tabular">${Math.round(Number(totals.conventionalPct) || 0)}%</div><div class="hygiene-lbl">Conventional</div></div>
            </div>
            ${renderCommitSizeBars(report.commitSizes)}
          </div>
          <div class="panel">
            <h3 class="panel-title">Top Conventional Scopes</h3>
            <p class="panel-sub">Most frequent <code>type(scope):</code> areas touched in ${esc(report.meta.year)}.</p>
            ${renderScopePills(report.topScopes)}
          </div>
        </div>
      </section>
    `;
  }

  function renderRepoCards(repos) {
    if (!repos.length) return `<div class="panel"><p class="panel-sub" style="margin:0">No repositories matched your search filter.</p></div>`;
    return repos.map((repo, idx) => `
      <button type="button" class="repo-card" data-repo-name="${esc(repo.name)}" aria-label="Open details for ${esc(repo.name)}">
        <div class="repo-card-top">
          <h3 class="repo-name">${esc(repo.name)}</h3>
          <span class="repo-share tabular">${repo.sharePct.toFixed(1)}%</span>
        </div>
        <div class="repo-stats">
          <span class="tabular"><strong>${fmtNum(repo.commits)}</strong> commits</span>
          <span>${esc(repo.topLanguage)}</span>
          <span class="delta-pos tabular">+${fmtCompact(repo.additions)}</span>
          <span class="delta-neg tabular">-${fmtCompact(repo.deletions)}</span>
          <span class="tabular">${repo.activeDays}d active</span>
          ${repo.releaseTags > 0 ? `<span class="tabular">${repo.releaseTags} tag${repo.releaseTags === 1 ? "" : "s"}</span>` : ""}
        </div>
        ${renderRepoSparkline(repo.monthly, idx % 2 === 0 ? "#45bc8d" : "#dca95d")}
        <span class="repo-cta-hint">Deep dive &rarr;</span>
      </button>
    `).join("");
  }

  function renderRepos(report, ui) {
    const contributors = Array.isArray(report.contributors) ? report.contributors : [];
    const teamHtml = contributors.length > 1 ? `
      <div class="panel" style="margin-top:16px">
        <h3 class="panel-title">Team Contributors</h3>
        <p class="panel-sub">Display names only — emails are never stored or rendered.</p>
        <div class="contributors-grid">${contributors.map((c) => `
          <div class="contributor-card">
            <p class="contributor-name">${esc(c.name)}</p>
            <div class="contributor-meta tabular">${fmtNum(c.commits)} commits · ${c.sharePct.toFixed(1)}% · ${c.activeDays}d active</div>
            ${c.topRepo ? `<div class="contributor-meta mono" style="margin-top:2px">${esc(c.topRepo)}</div>` : ""}
          </div>`).join("")}
        </div>
      </div>` : "";

    return `
      <section class="chapter" id="chapter-repos" data-chapter="4" aria-label="Portfolio Breakdown">
        ${chapterHeader(
          "05",
          "Repositories",
          `${fmtNum(report.totals.repos)} repositories carried the year`,
          report.meta.anonymized
            ? "Deterministic pseudonyms enabled. Original paths and names are never stored."
            : "Click any repository card to inspect its timeline, work-type mix, tags, and highlights."
        )}
        <div class="repo-toolbar no-print">
          <input type="search" id="repo-search" class="search-input" value="${esc(ui.repoQuery || "")}" placeholder="Search repositories or languages..." aria-label="Search repositories">
          <select id="repo-sort" class="sort-select" aria-label="Sort repositories">
            <option value="commits"${ui.repoSort === "commits" ? " selected" : ""}>Sort: Commits</option>
            <option value="lines"${ui.repoSort === "lines" ? " selected" : ""}>Sort: Lines Changed</option>
            <option value="activeDays"${ui.repoSort === "activeDays" ? " selected" : ""}>Sort: Active Days</option>
            <option value="tags"${ui.repoSort === "tags" ? " selected" : ""}>Sort: Release Tags</option>
          </select>
        </div>
        <div class="repo-grid" id="repo-grid">${renderRepoCards(report.repos)}</div>
        ${teamHtml}
      </section>
    `;
  }

  function renderMilestoneItems(milestones, filter = "all") {
    const filtered = (milestones || []).filter((m) => filter === "all" || m.type === filter);
    if (!filtered.length) return `<p class="panel-sub">No ${filter === "all" ? "milestones" : `${filter} milestones`} found in this window.</p>`;
    return filtered.map((m) => `
      <div class="milestone-item">
        <span class="milestone-date">${esc(m.date)}</span>
        <div>
          <p class="milestone-title">${m.type === "tag" ? "Tag · " : "Burst · "}${esc(m.title)} <span class="mono" style="color:var(--ink-dim);font-weight:400;font-size:0.78rem">${esc(m.repo)}</span></p>
          <p class="milestone-detail">${esc(m.detail)}</p>
        </div>
      </div>`).join("");
  }

  function renderIdentity(report, ui) {
    const { archetype, milestones } = report;
    const filter = ui.milestoneFilter || "all";
    return `
      <section class="chapter" id="chapter-identity" data-chapter="5" aria-label="Archetype and Milestones">
        ${chapterHeader(
          "06",
          "Archetype & Milestones",
          `Your builder signature: ${archetype.name}`,
          "Scored deterministically from commit rhythm, language breadth, hygiene mix, and shipping consistency."
        )}
        <div class="grid-asymmetric">
          <div class="archetype-hero">
            <p class="eyebrow" style="margin:0">Primary Archetype</p>
            <h3 class="archetype-name">${esc(archetype.name)}</h3>
            <p class="archetype-tagline">${esc(archetype.tagline)}</p>
            <p class="archetype-rationale">${esc(archetype.rationale)}</p>
            <div class="trait-pills">${archetype.traits.map((t) => `<span class="badge badge-emerald">${esc(t)}</span>`).join("")}</div>
            ${renderArchetypeRadar(archetype.scores)}
            <div style="margin-top:4px"><h4 class="panel-title" style="margin-bottom:10px">Archetype Affinity</h4>${renderArchetypeScores(archetype.scores)}</div>
          </div>
          <div class="panel">
            <h3 class="panel-title">Tags &amp; Burst Milestones</h3>
            <p class="panel-sub">Filter release tags and highest-output spikes in ${esc(report.meta.year)}.</p>
            <div class="filter-tabs no-print" role="group" aria-label="Filter milestones">
              ${[["all", "All"], ["tag", "Tags"], ["burst", "Bursts"]].map(([k, lbl]) =>
                `<button type="button" class="filter-tab${filter === k ? " is-active" : ""}" data-milestone-filter="${k}" aria-pressed="${filter === k ? "true" : "false"}">${lbl}</button>`
              ).join("")}
            </div>
            <div class="milestone-list" id="milestone-list">${renderMilestoneItems(milestones, filter)}</div>
          </div>
        </div>
      </section>
    `;
  }

  function renderShareStudio(report, cardState) {
    const fmt = cardState.format || "card";
    const slides = (GW.cardFormats && GW.cardFormats.CAROUSEL_SLIDES) || [
      { id: "cover", num: "01", label: "Cover" },
      { id: "velocity", num: "02", label: "Velocity" },
      { id: "rhythm", num: "03", label: "Rhythm" },
      { id: "repos", num: "04", label: "Portfolio" },
    ];
    return `<section class="chapter" id="chapter-share" data-chapter="6" aria-label="Share Card Studio">` +
      chapterHeader("07", "Share Studio", "Export cards, carousels & README badges", "Everything renders locally inside your browser. Enable Privacy Mode to redact repo names across every export format.") +
      `<div class="studio-format-tabs no-print" role="tablist" aria-label="Export format">` +
      [["card", "LinkedIn Card"], ["carousel", "4-Slide Carousel"], ["svg", "README SVG"]].map(([k, lbl]) =>
        `<button type="button" class="modal-tab${fmt === k ? " is-active" : ""}" role="tab" aria-selected="${fmt === k}" tabindex="${fmt === k ? 0 : -1}" data-studio-format="${k}">${lbl}</button>`
      ).join("") +
      `</div><div class="studio-layout"><div class="canvas-frame">` +
      `<div id="studio-preview-card"${fmt === "card" ? "" : " hidden"}><canvas id="share-card-canvas" width="1200" height="675" aria-label="1200 by 675 LinkedIn share card preview"></canvas></div>` +
      `<div id="studio-preview-carousel" class="carousel-wrap"${fmt === "carousel" ? "" : " hidden"}>` +
      `<canvas id="carousel-canvas" width="1080" height="1350" aria-label="1080 by 1350 LinkedIn carousel slide preview"></canvas>` +
      `<div class="carousel-nav no-print"><button type="button" class="btn-pill btn-pill-secondary btn-pill-sm" id="carousel-prev-btn" aria-label="Previous slide">&larr;</button>` +
      slides.map((s, i) => `<button type="button" class="filter-tab${cardState.slideIndex === i ? " is-active" : ""}" data-carousel-slide="${i}">${esc(s.num)} ${esc(s.label)}</button>`).join("") +
      `<button type="button" class="btn-pill btn-pill-secondary btn-pill-sm" id="carousel-next-btn" aria-label="Next slide">&rarr;</button></div></div>` +
      `<div id="studio-preview-svg" class="svg-preview-box"${fmt === "svg" ? "" : " hidden"}><div id="readme-svg-preview" style="width:100%"></div></div></div>` +
      `<div class="panel"><h3 class="panel-title" style="margin-bottom:14px">Customize Export</h3>` +
      `<div class="control-group"><span class="control-label">Export Theme</span><div class="segmented" role="group" aria-label="Export theme">` +
      `<button type="button" class="seg-btn${cardState.theme === "dark" ? " is-active" : ""}" data-card-theme="dark">Obsidian Dark</button>` +
      `<button type="button" class="seg-btn${cardState.theme === "light" ? " is-active" : ""}" data-card-theme="light">Editorial Light</button></div></div>` +
      `<div class="control-group"><label class="control-label" for="card-handle-input">Display Handle</label>` +
      `<input class="text-input" id="card-handle-input" type="text" maxlength="40" value="${esc(cardState.handle)}" placeholder="@your-handle"></div>` +
      `<div class="control-group"><label class="control-label" for="card-tagline-input">Custom Tagline (optional)</label>` +
      `<input class="text-input text-input-sans" id="card-tagline-input" type="text" maxlength="90" value="${esc(cardState.tagline || "")}" placeholder="${esc(report.archetype.tagline)}"></div>` +
      `<div class="control-group"><label class="toggle-row" for="card-privacy-toggle"><span>Hide Repo Names (Privacy Mode)</span>` +
      `<input id="card-privacy-toggle" type="checkbox"${cardState.hideRepos ? " checked" : ""}></label></div>` +
      `<div style="display:grid;gap:8px">` +
      `<button type="button" class="btn-pill" id="download-card-btn"${fmt === "svg" ? " hidden" : ""}>${fmt === "carousel" ? "Download Slide PNG" : "Download PNG (1200×675)"}</button>` +
      `<button type="button" class="btn-pill btn-pill-secondary" id="download-all-slides-btn"${fmt === "carousel" ? "" : " hidden"}>Download All 4 Slides</button>` +
      `<button type="button" class="btn-pill" id="copy-svg-btn"${fmt === "svg" ? "" : " hidden"}>Copy SVG Markup</button>` +
      `<button type="button" class="btn-pill btn-pill-secondary" id="download-svg-btn"${fmt === "svg" ? "" : " hidden"}>Download README SVG</button>` +
      `<button type="button" class="btn-pill btn-pill-secondary" id="copy-caption-btn">Copy LinkedIn Caption</button>` +
      `<button type="button" class="btn-pill btn-pill-secondary" id="download-json-btn">Export wrapped.json</button></div></div></div></section>`;
  }

  function renderAllChapters(report, cardState, uiState = {}) {
    return [
      renderCover(report),
      renderVelocity(report, uiState),
      renderRhythm(report, uiState),
      renderCraft(report),
      renderRepos(report, uiState),
      renderIdentity(report, uiState),
      renderShareStudio(report, cardState),
    ].join("\n");
  }

  GW.chapters = { CHAPTER_META, renderAllChapters, renderRepoCards, renderMilestoneItems, formatDeltaPill };
})(window);
