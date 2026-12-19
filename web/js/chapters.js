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
    renderRepoSparkline,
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
    return `
      <header class="chapter-head">
        <p class="eyebrow">${esc(num)} · ${esc(label)}</p>
        <h2 class="chapter-title">${esc(title)}</h2>
        <p class="chapter-lead">${esc(lead)}</p>
      </header>
    `;
  }

  function renderCover(report) {
    const { meta, totals, streaks, archetype } = report;
    const modeBadge = meta.sourceMode === "demo"
      ? `<span class="badge badge-brass">Synthetic Demo · Zero Real Repos</span>`
      : `<span class="badge badge-emerald">Local Offline Report</span>`;
    const anonBadge = meta.anonymized
      ? `<span class="badge badge-emerald">Anonymized Repo Names</span>`
      : "";

    return `
      <section class="chapter" id="chapter-cover" data-chapter="0" aria-label="Opening Cover">
        <div class="hero-panel">
          <p class="eyebrow">01 · Year in Commits · ${esc(meta.year)}</p>
          <h1 class="hero-title">${esc(meta.handle)}'s <span class="hero-accent">${esc(meta.year)}</span> Wrapped</h1>
          <div class="hero-meta-row">
            ${modeBadge}
            ${anonBadge}
            <span class="badge">${esc(meta.authorScope)}</span>
            <span class="badge">Timezone: ${esc(meta.timezone)}</span>
            <span class="badge badge-brass">${esc(archetype.name)}</span>
          </div>

          <div class="kpi-grid">
            <div class="kpi-card">
              <div class="kpi-label">Commits</div>
              <div class="kpi-value tabular">${fmtNum(totals.commits)}</div>
              <div class="kpi-sub">${totals.avgCommitsPerActiveDay} avg / active day</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Active Days</div>
              <div class="kpi-value tabular">${fmtNum(totals.activeDays)}</div>
              <div class="kpi-sub">Peak ${esc(totals.peakWeekday)} at ${esc(totals.peakHour)}:00</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Repositories</div>
              <div class="kpi-value tabular">${fmtNum(totals.repos)}</div>
              <div class="kpi-sub">${fmtNum(totals.releaseTags)} release tags shipped</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Longest Streak</div>
              <div class="kpi-value tabular">${streaks.longest}d</div>
              <div class="kpi-sub">${streaks.longestStart ? `${esc(streaks.longestStart)} → ${esc(streaks.longestEnd)}` : "No streak yet"}</div>
            </div>
          </div>

          <div class="hero-actions no-print">
            <button type="button" class="btn-pill" data-goto="1">Start Story &rarr;</button>
            <button type="button" class="btn-pill btn-pill-secondary" data-goto="6">Jump to Share Card</button>
            <button type="button" class="btn-pill btn-pill-secondary" data-open-loader="true">Load Your wrapped.json</button>
          </div>
        </div>
      </section>
    `;
  }

  function renderVelocity(report) {
    const peak = report.monthly.reduce((b, m) => (m.commits > b.commits ? m : b), report.monthly[0]);
    const dayRows = report.biggestDays.length
      ? report.biggestDays.map((d) => `
          <div class="day-row">
            <span class="day-date">${esc(d.date)}</span>
            <span class="day-note" title="${esc(d.highlight)}">${esc(d.highlight || d.repos.join(", "))}</span>
            <span class="day-count tabular">${fmtNum(d.commits)} commits</span>
          </div>
        `).join("")
      : `<p class="panel-sub">No active shipping days recorded.</p>`;

    return `
      <section class="chapter" id="chapter-velocity" data-chapter="1" aria-label="Velocity and Momentum">
        ${chapterHeader(
          "02",
          "Velocity & Momentum",
          `Peak output landed in ${peak.label}`,
          `${fmtNum(report.totals.commits)} commits moved +${fmtCompact(report.totals.additions)} / -${fmtCompact(report.totals.deletions)} lines (${fmtSignedCompact(report.totals.netLines)} net) across ${fmtNum(report.totals.netFilesChanged)} file edits.`
        )}
        <div class="grid-asymmetric">
          <div class="panel">
            <h3 class="panel-title">Monthly Commit Velocity</h3>
            <p class="panel-sub">Hover or focus any bar for monthly line delta and active days.</p>
            ${renderVelocityChart(report.monthly)}
          </div>
          <div class="panel">
            <h3 class="panel-title">Biggest Shipping Days</h3>
            <p class="panel-sub">Top 5 highest-throughput dates in ${esc(report.meta.year)}.</p>
            <div class="day-list">${dayRows}</div>
          </div>
        </div>
      </section>
    `;
  }

  function renderRhythm(report) {
    const { streaks, totals, heatmap, heatmapMax, calendar, meta } = report;
    return `
      <section class="chapter" id="chapter-rhythm" data-chapter="2" aria-label="Shipping Rhythm">
        ${chapterHeader(
          "03",
          "Shipping Rhythm",
          `${totals.peakWeekday}s around ${totals.peakHour}:00 were your zone`,
          `Rendered in ${meta.timezone}. Explore when deep focus consistently turned into commits.`
        )}
        <div class="panel" style="margin-bottom:16px">
          <h3 class="panel-title">7 × 24 Day × Hour Commit Heatmap</h3>
          <p class="panel-sub">Monday–Sunday across local hours 00–23.</p>
          ${renderHeatmap(heatmap, heatmapMax)}
        </div>
        <div class="panel">
          <div class="streak-strip">
            <div class="streak-box">
              <div class="streak-num tabular">${streaks.longest}d</div>
              <div class="streak-lbl">Longest Streak</div>
            </div>
            <div class="streak-box">
              <div class="streak-num tabular">${streaks.current}d</div>
              <div class="streak-lbl">Latest Run${streaks.currentEnd ? ` · ${esc(streaks.currentEnd)}` : ""}</div>
            </div>
            <div class="streak-box">
              <div class="streak-num tabular">${streaks.longestGapDays}d</div>
              <div class="streak-lbl">Longest Rest Gap</div>
            </div>
          </div>
          <h3 class="panel-title">${esc(meta.year)} Contribution Calendar</h3>
          <p class="panel-sub">Hover any square for the exact date and commit count.</p>
          ${renderCalendarRibbon(calendar, meta.year)}
        </div>
      </section>
    `;
  }

  function renderCraft(report) {
    const topLang = report.languages[0];
    const leadText = topLang
      ? `${topLang.name} led with ${topLang.sharePct.toFixed(1)}% share while your commit messages reveal how you balance new features against quality.`
      : "Language breakdown and Conventional Commit craft balance.";

    return `
      <section class="chapter" id="chapter-craft" data-chapter="3" aria-label="Languages and Craft">
        ${chapterHeader("04", "Languages & Craft", "Where your keystrokes went", leadText)}
        <div class="grid-2">
          <div class="panel">
            <h3 class="panel-title">Top Languages</h3>
            <p class="panel-sub">Ranked from file extensions inside git --numstat deltas.</p>
            ${renderLanguageBars(report.languages)}
          </div>
          <div class="panel">
            <h3 class="panel-title">Work-Type Mix</h3>
            <p class="panel-sub">Classified from Conventional Commit prefixes and action keywords.</p>
            ${renderWorkTypeMix(report.workTypes)}
          </div>
        </div>
      </section>
    `;
  }

  function renderRepos(report) {
    const cards = report.repos.length
      ? report.repos.slice(0, 12).map((repo, idx) => `
          <article class="repo-card">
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
          </article>
        `).join("")
      : `<div class="panel"><p class="panel-sub">No repositories matched the selected filters.</p></div>`;

    return `
      <section class="chapter" id="chapter-repos" data-chapter="4" aria-label="Portfolio Breakdown">
        ${chapterHeader(
          "05",
          "Repositories",
          `${fmtNum(report.totals.repos)} repositories carried the year`,
          report.meta.anonymized
            ? "Deterministic pseudonyms enabled via --anonymize-repos. Original paths and names are never stored."
            : "Every repo stays strictly on your machine. Run with --anonymize-repos anytime you want clean pseudonyms."
        )}
        <div class="repo-grid">${cards}</div>
      </section>
    `;
  }

  function renderIdentity(report) {
    const { archetype, milestones } = report;
    const traits = archetype.traits.map((t) => `<span class="badge badge-emerald">${esc(t)}</span>`).join("");
    const mItems = milestones.length
      ? milestones.map((m) => `
          <div class="milestone-item">
            <span class="milestone-date">${esc(m.date)}</span>
            <div>
              <p class="milestone-title">${m.type === "tag" ? "Tag · " : "Burst · "}${esc(m.title)} <span class="mono" style="color:var(--ink-dim);font-weight:400;font-size:0.78rem">${esc(m.repo)}</span></p>
              <p class="milestone-detail">${esc(m.detail)}</p>
            </div>
          </div>
        `).join("")
      : `<p class="panel-sub">No release tags or burst milestones detected in this year.</p>`;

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
            <div class="trait-pills">${traits}</div>
            <div style="margin-top:8px">
              <h4 class="panel-title" style="margin-bottom:10px">Archetype Affinity</h4>
              ${renderArchetypeScores(archetype.scores)}
            </div>
          </div>
          <div class="panel">
            <h3 class="panel-title">Tags &amp; Burst Milestones</h3>
            <p class="panel-sub">Release tags in ${esc(report.meta.year)} alongside your biggest shipping spikes.</p>
            <div class="milestone-list">${mItems}</div>
          </div>
        </div>
      </section>
    `;
  }

  function renderShareStudio(report, cardState) {
    return `
      <section class="chapter" id="chapter-share" data-chapter="6" aria-label="Share Card Studio">
        ${chapterHeader(
          "07",
          "Share Card Studio",
          "Export a crisp 1200×675 LinkedIn PNG",
          "Everything renders locally inside an HTML5 canvas. Toggle privacy mode to redact repo names before downloading."
        )}
        <div class="studio-layout">
          <div class="canvas-frame">
            <canvas id="share-card-canvas" width="1200" height="675" aria-label="1200 by 675 shareable Git Wrapped summary card preview"></canvas>
          </div>
          <div class="panel">
            <h3 class="panel-title" style="margin-bottom:14px">Customize Share Card</h3>

            <div class="control-group">
              <span class="control-label">Card Theme</span>
              <div class="segmented" role="group" aria-label="Card theme">
                <button type="button" class="seg-btn ${cardState.theme === "dark" ? "is-active" : ""}" data-card-theme="dark">Obsidian Dark</button>
                <button type="button" class="seg-btn ${cardState.theme === "light" ? "is-active" : ""}" data-card-theme="light">Editorial Light</button>
              </div>
            </div>

            <div class="control-group">
              <label class="control-label" for="card-handle-input">Display Handle</label>
              <input class="text-input" id="card-handle-input" type="text" maxlength="40" value="${esc(cardState.handle)}" placeholder="@your-handle">
            </div>

            <div class="control-group">
              <label class="toggle-row" for="card-privacy-toggle">
                <span>Hide Repo Names (Privacy Mode)</span>
                <input id="card-privacy-toggle" type="checkbox" ${cardState.hideRepos ? "checked" : ""}>
              </label>
            </div>

            <div style="display:grid;gap:8px">
              <button type="button" class="btn-pill" id="download-card-btn">Download PNG (1200×675)</button>
              <button type="button" class="btn-pill btn-pill-secondary" id="download-json-btn">Export wrapped.json</button>
            </div>

            <p class="panel-sub" style="margin-top:14px;margin-bottom:0">
              Generate your own report locally anytime: <code>npx git-wrapped --dir ~/code</code>
            </p>
          </div>
        </div>
      </section>
    `;
  }

  function renderAllChapters(report, cardState) {
    return [
      renderCover(report),
      renderVelocity(report),
      renderRhythm(report),
      renderCraft(report),
      renderRepos(report),
      renderIdentity(report),
      renderShareStudio(report, cardState),
    ].join("\n");
  }

  GW.chapters = { CHAPTER_META, renderAllChapters };
})(window);
