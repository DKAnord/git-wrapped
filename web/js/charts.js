(function initCharts(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const { esc, fmtNum, fmtCompact } = GW.loader;

  const RADAR_ORDER = [
    "midnight-architect",
    "dawn-sprinter",
    "weekend-shipper",
    "refactor-surgeon",
    "polyglot-builder",
    "steady-craftsperson",
  ];

  function renderVelocityChart(monthly, yoy, showYoy, selectedIdx) {
    const W = 680;
    const H = 260;
    const padL = 42;
    const padR = 16;
    const padT = 24;
    const padB = 34;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const prevSeries = showYoy && yoy && Array.isArray(yoy.monthlyPrev) ? yoy.monthlyPrev : null;
    const maxCur = Math.max(1, ...monthly.map((m) => m.commits));
    const maxPrev = prevSeries ? Math.max(0, ...prevSeries) : 0;
    const maxVal = Math.max(maxCur, maxPrev, 1);
    const peakIdx = monthly.reduce((best, m, i) => (m.commits > monthly[best].commits ? i : best), 0);

    const step = innerW / 12;
    const barW = prevSeries ? Math.min(20, step * 0.36) : Math.min(34, step * 0.62);

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const y = padT + innerH * (1 - t);
      const val = Math.round(maxVal * t);
      return `<line class="svg-grid" x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"/>` +
        `<text class="svg-label" x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${val}</text>`;
    }).join("");

    const curPts = [];
    const prevPts = [];
    const groups = monthly.map((m, i) => {
      const cx = padL + step * i + step / 2;
      const curH = (m.commits / maxVal) * innerH;
      const curY = padT + innerH - curH;
      const curX = prevSeries ? cx + 1 : cx - barW / 2;
      curPts.push(`${(curX + barW / 2).toFixed(1)},${curY.toFixed(1)}`);

      const isPeak = i === peakIdx && m.commits > 0;
      const isSelected = selectedIdx === i;
      const fill = isPeak ? "var(--brass)" : "url(#velBarGrad)";

      let prevRect = "";
      let prevNote = "";
      if (prevSeries) {
        const pv = Math.max(0, Number(prevSeries[i]) || 0);
        const ph = (pv / maxVal) * innerH;
        const py = padT + innerH - ph;
        const px = cx - barW - 1;
        prevPts.push(`${(px + barW / 2).toFixed(1)},${py.toFixed(1)}`);
        prevRect = `<rect class="vel-bar-prev" x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(pv ? 2 : 0, ph).toFixed(1)}" rx="4"/>`;
        prevNote = ` · ${yoy.prevYear}: ${fmtNum(pv)}`;
      }

      const tipBody = `${fmtNum(m.commits)} commits · ${fmtNum(m.activeDays)} active days · +${fmtCompact(m.additions)} / -${fmtCompact(m.deletions)}${prevNote}`;
      const aria = `${m.label}: ${m.commits} commits${prevNote}. Press Enter for details.`;
      return `
        <g class="vel-bar-group${isSelected ? " is-selected" : ""}" data-month-idx="${i}" role="button" tabindex="0" aria-label="${esc(aria)}" aria-pressed="${isSelected ? "true" : "false"}"
          data-tip-title="${esc(m.label)} (${isPeak ? "Peak Month" : "Velocity"})" data-tip-body="${esc(tipBody)}">
          <rect class="vel-bar-hit" x="${(padL + step * i).toFixed(1)}" y="${padT}" width="${step.toFixed(1)}" height="${innerH + 22}"/>
          ${prevRect}
          <rect class="vel-bar" x="${curX.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(m.commits ? 2 : 0, curH).toFixed(1)}" rx="5" fill="${fill}"/>
          ${isPeak ? `<text class="svg-label-strong" x="${(curX + barW / 2).toFixed(1)}" y="${(curY - 7).toFixed(1)}" text-anchor="middle">${m.commits}</text>` : ""}
          <text class="svg-label" x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle">${esc(m.label)}</text>
        </g>
      `;
    }).join("");

    const curLine = curPts.length ? `<path class="vel-line-cur" d="M ${curPts.join(" L ")}" pointer-events="none"/>` : "";
    const prevLine = prevPts.length ? `<path class="vel-line-prev" d="M ${prevPts.join(" L ")}" pointer-events="none"/>` : "";

    return `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly commit velocity bar chart. Click or focus any month for breakdown.">
        <defs>
          <linearGradient id="velBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style="stop-color:var(--vel-stop-top);stop-opacity:0.94"/>
            <stop offset="100%" style="stop-color:var(--vel-stop-bot);stop-opacity:0.34"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${prevLine}
        ${curLine}
        ${groups}
      </svg>
    `;
  }

  function heatFill(value, maxVal) {
    if (!value || maxVal <= 0) return "var(--heat-0)";
    const ratio = value / maxVal;
    if (ratio < 0.22) return "var(--heat-1)";
    if (ratio < 0.45) return "var(--heat-2)";
    if (ratio < 0.72) return "var(--heat-3)";
    return "var(--heat-4)";
  }

  function renderHeatmap(heatmap, maxVal) {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const cellW = 24;
    const cellH = 22;
    const gap = 4;
    const padL = 38;
    const padT = 22;
    const W = padL + 24 * (cellW + gap);
    const H = padT + 7 * (cellH + gap) + 6;

    const hourLabels = [0, 3, 6, 9, 12, 15, 18, 21].map((h) => {
      const x = padL + h * (cellW + gap) + cellW / 2;
      return `<text class="svg-label" x="${x}" y="14" text-anchor="middle">${String(h).padStart(2, "0")}</text>`;
    }).join("");

    const rows = days.map((day, d) => {
      const y = padT + d * (cellH + gap);
      const cells = Array.from({ length: 24 }, (_, h) => {
        const val = heatmap[d]?.[h] || 0;
        const x = padL + h * (cellW + gap);
        const title = `${day} ${String(h).padStart(2, "0")}:00`;
        const body = val === 1 ? "1 commit" : `${fmtNum(val)} commits`;
        return `<rect class="heat-cell" tabindex="0" x="${x}" y="${y}" width="${cellW}" height="${cellH}" rx="4" style="fill:${heatFill(val, maxVal)}" data-tip-title="${esc(title)}" data-tip-body="${esc(body)}"/>`;
      }).join("");
      return `<text class="svg-label" x="${padL - 8}" y="${y + cellH / 2 + 4}" text-anchor="end">${day}</text>${cells}`;
    }).join("");

    return `
      <div class="chart-scroll">
        <svg class="chart-svg" style="min-width:520px" viewBox="0 0 ${W} ${H}" role="img" aria-label="7 by 24 day and hour commit rhythm heatmap">
          ${hourLabels}
          ${rows}
        </svg>
      </div>
      <div class="heat-legend" aria-hidden="true">
        <span>Less</span>
        <span class="heat-swatch" style="background:var(--heat-0)"></span>
        <span class="heat-swatch" style="background:var(--heat-1)"></span>
        <span class="heat-swatch" style="background:var(--heat-2)"></span>
        <span class="heat-swatch" style="background:var(--heat-3)"></span>
        <span class="heat-swatch" style="background:var(--heat-4)"></span>
        <span>More</span>
      </div>
    `;
  }

  function renderCalendarRibbon(calendar, year, selectedDate) {
    const start = Date.UTC(year, 0, 1);
    const startDay = (new Date(start).getUTCDay() + 6) % 7;
    const end = Date.UTC(year, 11, 31);
    const totalDays = Math.floor((end - start) / 86400000) + 1;
    const maxDay = Math.max(1, ...Object.values(calendar || {}));

    const cell = 11;
    const gap = 3;
    const padL = 32;
    const padT = 18;
    const weeks = Math.ceil((totalDays + startDay) / 7);
    const W = padL + weeks * (cell + gap) + 4;
    const H = padT + 7 * (cell + gap) + 4;

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let lastCol = -4;
    const monthLabels = months.map((lbl, m) => {
      const mStart = Date.UTC(year, m, 1);
      const dayIdx = Math.floor((mStart - start) / 86400000);
      const col = Math.floor((dayIdx + startDay) / 7);
      if (col - lastCol < 3) return "";
      lastCol = col;
      return `<text class="svg-label" x="${padL + col * (cell + gap)}" y="12">${lbl}</text>`;
    }).join("");

    const wkLabels = [[0, "Mon"], [2, "Wed"], [4, "Fri"]].map(([row, lbl]) => {
      const y = padT + row * (cell + gap) + cell - 1;
      return `<text class="svg-label" x="${padL - 6}" y="${y}" text-anchor="end">${lbl}</text>`;
    }).join("");

    let rects = "";
    for (let i = 0; i < totalDays; i += 1) {
      const key = new Date(start + i * 86400000).toISOString().slice(0, 10);
      const count = calendar[key] || 0;
      const pos = i + startDay;
      const col = Math.floor(pos / 7);
      const row = pos % 7;
      const x = padL + col * (cell + gap);
      const y = padT + row * (cell + gap);
      const sel = selectedDate === key ? " is-selected" : "";
      const interactive = count > 0 ? ` tabindex="0" role="button" aria-label="${esc(key)}: ${count} commit${count === 1 ? "" : "s"}"` : "";
      rects += `<rect class="heat-cell${sel}" data-cal-date="${esc(key)}"${interactive} x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" style="fill:${heatFill(count, maxDay)}" data-tip-title="${esc(key)}" data-tip-body="${count} commit${count === 1 ? "" : "s"}"/>`;
    }

    return `
      <div class="chart-scroll">
        <svg class="chart-svg" style="min-width:640px" viewBox="0 0 ${W} ${H}" role="img" aria-label="${year} daily contribution calendar">
          ${monthLabels}
          ${wkLabels}
          ${rects}
        </svg>
      </div>
    `;
  }

  function renderBars(items, renderMeta) {
    return `<div class="bar-list">${items.map((item) => `
      <div class="bar-row">
        <div class="bar-meta">${renderMeta(item)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(item.pct > 0 ? 2 : 0, item.pct)}%;background:${esc(item.color)}"></div></div>
      </div>
    `).join("")}</div>`;
  }

  function renderLanguageBars(languages) {
    if (!languages.length) return `<p class="panel-sub">No source-language file extensions recorded in this window.</p>`;
    return renderBars(
      languages.map((l) => ({ ...l, pct: l.sharePct })),
      (l) => `<span class="bar-name"><span class="bar-dot" style="background:${esc(l.color)}"></span>${esc(l.name)}</span>` +
        `<span class="mono" style="color:var(--ink-muted);font-size:0.79rem">${l.sharePct.toFixed(1)}%${l.lines > 0 ? ` · ${fmtCompact(l.lines)} L` : ""}</span>`
    );
  }

  function renderWorkTypeMix(workTypes) {
    const active = (workTypes || []).filter((w) => w.count > 0);
    if (!active.length) return `<p class="panel-sub">No commit classifications available.</p>`;
    const segments = active.map((w) => `
      <div class="stacked-seg" style="width:${w.pct}%;background:${esc(w.color)}"
        data-tip-title="${esc(w.label)}" data-tip-body="${fmtNum(w.count)} commits (${w.pct.toFixed(1)}%)"></div>
    `).join("");
    const legend = renderBars(workTypes, (w) =>
      `<span class="bar-name"><span class="bar-dot" style="background:${esc(w.color)}"></span>${esc(w.label)}</span>` +
      `<span class="mono" style="color:var(--ink-muted);font-size:0.79rem">${fmtNum(w.count)} · ${w.pct.toFixed(1)}%</span>`
    );
    return `<div class="stacked-bar" role="img" aria-label="Commit work type distribution">${segments}</div>${legend}`;
  }

  function renderCommitSizeBars(commitSizes) {
    const colors = { micro: "#67d6a9", focused: "#45bc8d", substantial: "#dca95d", mega: "#d48263" };
    const list = Array.isArray(commitSizes) ? commitSizes : [];
    if (!list.length) return `<p class="panel-sub">Commit line-size histogram unavailable for this report.</p>`;
    return renderBars(
      list.map((s) => ({ ...s, color: colors[s.key] || "#dca95d" })),
      (s) => `<span class="bar-name"><span class="bar-dot" style="background:${esc(s.color)}"></span>${esc(s.label)} <span class="mono" style="color:var(--ink-dim);font-size:0.74rem">${esc(s.rangeLabel)}</span></span>` +
        `<span class="mono" style="color:var(--ink-muted);font-size:0.79rem">${fmtNum(s.count)} · ${s.pct.toFixed(1)}%</span>`
    );
  }

  function renderScopePills(topScopes) {
    const list = Array.isArray(topScopes) ? topScopes : [];
    if (!list.length) return `<p class="panel-sub">No scoped Conventional Commits (<code>type(scope):</code>) detected in this window.</p>`;
    return `<div class="scope-pills">${list.map((s) =>
      `<span class="scope-pill" title="${fmtNum(s.count)} commits (${s.pct.toFixed(1)}%)">${esc(s.scope)} <span class="scope-pill-count">${fmtNum(s.count)}</span></span>`
    ).join("")}</div>`;
  }

  function renderRepoSparkline(monthlyCounts, color = "#45bc8d") {
    const counts = Array.isArray(monthlyCounts) ? monthlyCounts : Array(12).fill(0);
    const maxVal = Math.max(1, ...counts);
    const W = 240;
    const H = 36;
    const step = W / 11;
    const pts = counts.map((v, i) => `${(i * step).toFixed(1)},${(H - 4 - (v / maxVal) * (H - 10)).toFixed(1)}`);
    return `<svg class="sparkline-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">` +
      `<path d="M 0,${H} L ${pts.join(" L ")} L ${W},${H} Z" fill="${esc(color)}" fill-opacity="0.16"/>` +
      `<path d="M ${pts.join(" L ")}" fill="none" stroke="${esc(color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  function renderArchetypeRadar(scores) {
    const ordered = [...(scores || [])].sort((a, b) => {
      const ia = RADAR_ORDER.indexOf(a.id);
      const ib = RADAR_ORDER.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }).slice(0, 6);
    if (ordered.length < 3) return "";

    const cx = 210;
    const cy = 152;
    const R = 84;
    const n = ordered.length;
    const pt = (idx, r) => {
      const angle = ((idx * 360) / n - 90) * (Math.PI / 180);
      return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
    };

    const rings = [0.25, 0.5, 0.75, 1].map((t) => {
      const d = ordered.map((_, i) => pt(i, R * t).map((v) => v.toFixed(1)).join(",")).join(" ");
      return `<polygon class="svg-radar-ring" points="${d}"/>`;
    }).join("");

    const axes = ordered.map((_, i) => {
      const [x, y] = pt(i, R);
      return `<line class="svg-radar-axis" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    }).join("");

    const polyPts = ordered.map((s, i) => pt(i, R * (Math.max(6, s.score) / 100)).map((v) => v.toFixed(1)).join(",")).join(" ");
    const dots = ordered.map((s, i) => {
      const [x, y] = pt(i, R * (Math.max(6, s.score) / 100));
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${esc(s.color)}" stroke="var(--surface)" stroke-width="1.5"/>`;
    }).join("");

    const labels = ordered.map((s, i) => {
      const [lx, ly] = pt(i, R + 22);
      const dx = lx - cx;
      const anchor = Math.abs(dx) < 12 ? "middle" : dx > 0 ? "start" : "end";
      const words = s.name.split(" ");
      const line1 = words[0] || s.name;
      const line2 = words.slice(1).join(" ");
      const baseY = ly + (Math.abs(dx) < 12 ? (ly < cy ? -14 : 6) : -4);
      return `<text class="svg-radar-label" x="${lx.toFixed(1)}" y="${baseY.toFixed(1)}" text-anchor="${anchor}">` +
        `<tspan x="${lx.toFixed(1)}" dy="0">${esc(line1)}</tspan>` +
        (line2 ? `<tspan x="${lx.toFixed(1)}" dy="12">${esc(line2)}</tspan>` : "") +
        `<tspan class="svg-radar-score" x="${lx.toFixed(1)}" dy="13">${s.score}/100</tspan></text>`;
    }).join("");

    const summary = ordered.map((s) => `${s.name} ${s.score}`).join(", ");
    return `<svg class="radar-svg" viewBox="0 0 420 308" role="img" aria-label="Archetype affinity radar chart: ${esc(summary)}">` +
      `${rings}${axes}<polygon class="svg-radar-poly" points="${polyPts}"/>${dots}${labels}</svg>`;
  }

  function renderArchetypeScores(scores) {
    return renderBars((scores || []).map((s) => ({ ...s, pct: Math.max(3, s.score) })), (s) =>
      `<span class="bar-name"><span class="bar-dot" style="background:${esc(s.color)}"></span>${esc(s.name)}</span>` +
      `<span class="mono" style="color:var(--ink-muted);font-size:0.79rem">${s.score}/100</span>`
    );
  }

  function attachTooltips(root) {
    const tip = document.getElementById("floating-tooltip");
    if (!tip || !root) return;
    const show = (target, x, y) => {
      const title = target.getAttribute("data-tip-title");
      const body = target.getAttribute("data-tip-body");
      if (!title && !body) return;
      tip.innerHTML = `<div class="tooltip-title">${esc(title || "")}</div><div class="tooltip-body">${esc(body || "")}</div>`;
      tip.hidden = false;
      const rect = tip.getBoundingClientRect();
      tip.style.left = `${Math.max(10, Math.min(global.innerWidth - rect.width - 10, x + 14))}px`;
      tip.style.top = `${Math.max(10, Math.min(global.innerHeight - rect.height - 10, y - rect.height - 12))}px`;
    };
    const hide = () => { tip.hidden = true; };
    root.addEventListener("pointermove", (e) => {
      const el = e.target.closest("[data-tip-title]");
      if (!el) { hide(); return; }
      show(el, e.clientX, e.clientY);
    });
    root.addEventListener("pointerleave", hide);
    root.addEventListener("focusin", (e) => {
      const el = e.target.closest("[data-tip-title]");
      if (!el) return;
      const r = el.getBoundingClientRect();
      show(el, r.left + r.width / 2, r.top);
    });
    root.addEventListener("focusout", hide);
  }

  GW.charts = {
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
    attachTooltips,
  };
})(window);
