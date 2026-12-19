(function initCharts(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const { esc, fmtNum, fmtCompact } = GW.loader;

  function renderVelocityChart(monthly) {
    const W = 680;
    const H = 250;
    const padL = 42;
    const padR = 16;
    const padT = 22;
    const padB = 34;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const maxVal = Math.max(1, ...monthly.map((m) => m.commits));
    const peakIdx = monthly.reduce((best, m, i) => (m.commits > monthly[best].commits ? i : best), 0);

    const step = innerW / 12;
    const barW = Math.min(34, step * 0.62);

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const y = padT + innerH * (1 - t);
      const val = Math.round(maxVal * t);
      return `
        <line class="svg-grid" x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"/>
        <text class="svg-label" x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${val}</text>
      `;
    }).join("");

    const pts = [];
    const bars = monthly.map((m, i) => {
      const h = (m.commits / maxVal) * innerH;
      const cx = padL + step * i + step / 2;
      const x = cx - barW / 2;
      const y = padT + innerH - h;
      pts.push(`${cx.toFixed(1)},${y.toFixed(1)}`);
      const isPeak = i === peakIdx && m.commits > 0;
      const fill = isPeak ? "#dca95d" : "url(#barGrad)";
      const tipBody = `${fmtNum(m.commits)} commits · ${fmtNum(m.activeDays)} active days · +${fmtCompact(m.additions)} / -${fmtCompact(m.deletions)}`;
      return `
        <rect class="vel-bar" tabindex="0" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, h).toFixed(1)}" rx="5" fill="${fill}"
          data-tip-title="${esc(m.label)} (${isPeak ? "Peak Month" : "Velocity"})" data-tip-body="${esc(tipBody)}"/>
        ${isPeak ? `<text class="svg-label-strong" x="${cx.toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="middle" fill="#ecc480">${m.commits}</text>` : ""}
        <text class="svg-label" x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle">${esc(m.label)}</text>
      `;
    }).join("");

    const linePath = pts.length ? `M ${pts.join(" L ")}` : "";
    return `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly commit velocity bar chart">
        <defs>
          <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#45bc8d" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="#45bc8d" stop-opacity="0.32"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${bars}
        ${linePath ? `<path d="${linePath}" fill="none" stroke="rgba(236,196,128,0.52)" stroke-width="1.6" stroke-dasharray="3 3" pointer-events="none"/>` : ""}
      </svg>
    `;
  }

  function heatColor(value, maxVal) {
    if (!value || maxVal <= 0) return "rgba(241, 237, 226, 0.05)";
    const ratio = value / maxVal;
    if (ratio < 0.22) return "rgba(69, 188, 141, 0.25)";
    if (ratio < 0.45) return "rgba(69, 188, 141, 0.55)";
    if (ratio < 0.72) return "rgba(220, 169, 93, 0.65)";
    return "#ecc480";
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
        return `<rect class="heat-cell" tabindex="0" x="${x}" y="${y}" width="${cellW}" height="${cellH}" rx="4" fill="${heatColor(val, maxVal)}" data-tip-title="${esc(title)}" data-tip-body="${esc(body)}"/>`;
      }).join("");
      return `<text class="svg-label" x="${padL - 8}" y="${y + cellH / 2 + 4}" text-anchor="end">${day}</text>${cells}`;
    }).join("");

    return `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="7 by 24 day and hour commit rhythm heatmap">
        ${hourLabels}
        ${rows}
      </svg>
      <div class="heat-legend" aria-hidden="true">
        <span>Less</span>
        <span class="heat-swatch" style="background: rgba(241,237,226,0.05)"></span>
        <span class="heat-swatch" style="background: rgba(69,188,141,0.25)"></span>
        <span class="heat-swatch" style="background: rgba(69,188,141,0.55)"></span>
        <span class="heat-swatch" style="background: rgba(220,169,93,0.65)"></span>
        <span class="heat-swatch" style="background: #ecc480"></span>
        <span>More</span>
      </div>
    `;
  }

  function renderCalendarRibbon(calendar, year) {
    const start = Date.UTC(year, 0, 1);
    const startDay = (new Date(start).getUTCDay() + 6) % 7; // Mon=0
    const end = Date.UTC(year, 11, 31);
    const totalDays = Math.floor((end - start) / 86400000) + 1;
    const vals = Object.values(calendar || {});
    const maxDay = Math.max(1, ...vals);

    const cell = 10;
    const gap = 3;
    const weeks = Math.ceil((totalDays + startDay) / 7);
    const W = weeks * (cell + gap) + 4;
    const H = 7 * (cell + gap) + 4;

    let rects = "";
    for (let i = 0; i < totalDays; i += 1) {
      const dt = new Date(start + i * 86400000);
      const key = dt.toISOString().slice(0, 10);
      const count = calendar[key] || 0;
      const pos = i + startDay;
      const col = Math.floor(pos / 7);
      const row = pos % 7;
      const x = 2 + col * (cell + gap);
      const y = 2 + row * (cell + gap);
      rects += `<rect class="heat-cell" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${heatColor(count, maxDay)}" data-tip-title="${esc(key)}" data-tip-body="${count} commit${count === 1 ? "" : "s"}"/>`;
    }

    return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${year} daily contribution calendar">${rects}</svg>`;
  }

  function renderLanguageBars(languages) {
    if (!languages.length) {
      return `<p class="panel-sub">No source-language file extensions recorded in this window.</p>`;
    }
    const items = languages.map((lang) => `
      <div class="bar-row">
        <div class="bar-meta">
          <span class="bar-name"><span class="bar-dot" style="background:${esc(lang.color)}"></span>${esc(lang.name)}</span>
          <span class="mono" style="color:var(--ink-muted);font-size:0.8rem">${lang.sharePct.toFixed(1)}% · ${fmtCompact(lang.lines)} lines</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, lang.sharePct)}%;background:${esc(lang.color)}"></div></div>
      </div>
    `).join("");
    return `<div class="bar-list">${items}</div>`;
  }

  function renderWorkTypeMix(workTypes) {
    const active = workTypes.filter((w) => w.count > 0);
    if (!active.length) {
      return `<p class="panel-sub">No commit classifications available.</p>`;
    }
    const segments = active.map((w) => `
      <div class="stacked-seg" style="width:${w.pct}%;background:${esc(w.color)}"
        data-tip-title="${esc(w.label)}" data-tip-body="${fmtNum(w.count)} commits (${w.pct.toFixed(1)}%)"></div>
    `).join("");

    const legend = workTypes.map((w) => `
      <div class="bar-row">
        <div class="bar-meta">
          <span class="bar-name"><span class="bar-dot" style="background:${esc(w.color)}"></span>${esc(w.label)}</span>
          <span class="mono" style="color:var(--ink-muted);font-size:0.8rem">${fmtNum(w.count)} · ${w.pct.toFixed(1)}%</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${w.pct}%;background:${esc(w.color)}"></div></div>
      </div>
    `).join("");

    return `<div class="stacked-bar" role="img" aria-label="Commit work type distribution">${segments}</div><div class="bar-list">${legend}</div>`;
  }

  function renderRepoSparkline(monthlyCounts, color = "#45bc8d") {
    const counts = Array.isArray(monthlyCounts) ? monthlyCounts : Array(12).fill(0);
    const maxVal = Math.max(1, ...counts);
    const W = 240;
    const H = 36;
    const step = W / 11;
    const pts = counts.map((v, i) => `${(i * step).toFixed(1)},${(H - 4 - (v / maxVal) * (H - 10)).toFixed(1)}`);
    const area = `M 0,${H} L ${pts.join(" L ")} L ${W},${H} Z`;
    return `
      <svg class="sparkline-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <path d="${area}" fill="${color}" fill-opacity="0.16"/>
        <path d="M ${pts.join(" L ")}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }

  function renderArchetypeScores(scores) {
    return `<div class="bar-list">${scores.map((s) => `
      <div class="bar-row">
        <div class="bar-meta">
          <span class="bar-name"><span class="bar-dot" style="background:${esc(s.color)}"></span>${esc(s.name)}</span>
          <span class="mono" style="color:var(--ink-muted);font-size:0.8rem">${s.score}/100</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(3, s.score)}%;background:${esc(s.color)}"></div></div>
      </div>
    `).join("")}</div>`;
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
      const left = Math.max(10, Math.min(global.innerWidth - rect.width - 10, x + 14));
      const top = Math.max(10, Math.min(global.innerHeight - rect.height - 10, y - rect.height - 12));
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    };

    const hide = () => {
      tip.hidden = true;
    };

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
    renderRepoSparkline,
    renderArchetypeScores,
    attachTooltips,
  };
})(window);
