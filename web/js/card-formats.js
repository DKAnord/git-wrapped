(function initCardFormats(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const { CARD_THEMES, roundRect, truncate } = GW.card;
  const fmtNum = (n) => (GW.loader && GW.loader.fmtNum ? GW.loader.fmtNum(n) : String(Math.round(Number(n) || 0)));
  const fmtCompact = (n) => (GW.loader && GW.loader.fmtCompact ? GW.loader.fmtCompact(n) : String(Math.round(Number(n) || 0)));

  const CAROUSEL_SLIDES = [
    { id: "cover", num: "01", label: "Cover" }, { id: "velocity", num: "02", label: "Velocity & YoY" },
    { id: "rhythm", num: "03", label: "Rhythm & Craft" }, { id: "portfolio", num: "04", label: "Portfolio & Milestones" },
  ];
  const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';
  const SANS = 'ui-sans-serif, -apple-system, "Segoe UI", sans-serif';
  const SERIF = 'Georgia, "Palatino Linotype", serif';
  const escXml = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  const fmtDelta = (pct) => { const n = Math.round(Number(pct) || 0); return n > 0 ? `+${n}%` : `${n}%`; };
  const peakOf = (rep) => (Array.isArray(rep.monthly) ? rep.monthly : []).reduce((b, m) => ((m.commits || 0) > (b.commits || 0) ? m : b), (rep.monthly && rep.monthly[0]) || { label: "Jan", commits: 0 });
  const box = (ctx, x, y, w, h, r, fill, stroke, lw = 1) => {
    roundRect(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };
  const txt = (ctx, s, x, y, fill, font, align = "left") => {
    ctx.fillStyle = fill; ctx.font = font; ctx.textAlign = align; ctx.fillText(s, x, y);
    if (align !== "left") ctx.textAlign = "left";
  };
  const pill = (ctx, x, y, label, fg, bg, stroke, h = 34, size = 14) => {
    ctx.font = `600 ${size}px ${MONO}`;
    const w = ctx.measureText(label).width + 32;
    box(ctx, x, y, w, h, h / 2, bg, stroke, 1.2);
    txt(ctx, label, x + 16, y + h / 2 + size * 0.34, fg, `600 ${size}px ${MONO}`);
    return w;
  };
  const buildRepoMap = (rep) => {
    const map = new Map();
    (Array.isArray(rep && rep.repos) ? rep.repos : []).forEach((r, i) => { if (r && r.name) map.set(String(r.name), `Private Repo #${i + 1}`); });
    return map;
  };
  const maskRepo = (name, map, idx, hide) => (!hide ? String(name || "repository") : map.get(String(name || "")) || `Private Repo #${(idx || 0) + 1}`);
  function redactText(text, map, hide) {
    let out = String(text || "");
    if (!hide || !out) return out;
    for (const [raw, mask] of [...map.entries()].sort((a, b) => b[0].length - a[0].length)) {
      if (raw.length < 2) continue;
      out = out.replace(new RegExp(`(?<![A-Za-z0-9_-])${raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_-])`, "gi"), mask);
    }
    return out;
  }
  function wrapLines(ctx, text, maxW, maxLines) {
    const lines = []; let cur = "";
    for (const w of String(text || "").split(/\s+/).filter(Boolean)) {
      const next = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(next).width <= maxW) cur = next;
      else { if (cur) lines.push(cur); cur = w; if (lines.length === maxLines - 1) break; }
    }
    if (cur && lines.length < maxLines) lines.push(truncate(ctx, cur, maxW));
    return lines;
  }

  function drawShell(ctx, t, rep, opts, idx) {
    const W = 1080, H = 1350, meta = rep.meta || {}, year = meta.year || 2026;
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, t.bgTop); bg.addColorStop(1, t.bgBottom);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    [[180, 140, 560, t.glowBrass], [900, 1140, 540, t.glowEmerald]].forEach(([gx, gy, gr, col]) => {
      const g = ctx.createRadialGradient(gx, gy, 20, gx, gy, gr);
      g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    });
    ctx.fillStyle = t.line;
    for (let x = 40; x < W; x += 52) for (let y = 40; y < H; y += 52) ctx.fillRect(x, y, 1.5, 1.5);
    box(ctx, 48, 48, W - 96, H - 96, 28, t.cardBg, t.lineAccent, 1.8);

    txt(ctx, `GIT WRAPPED · ${year}`, 96, 118, t.brass, `600 17px ${MONO}`);
    if (opts.hideRepos) {
      ctx.font = `600 14px ${MONO}`;
      pill(ctx, 984 - (ctx.measureText("PRIVACY MODE ACTIVE").width + 32), 94, "PRIVACY MODE ACTIVE", t.emerald, t.emeraldSoft, t.emerald, 36, 14);
    } else {
      txt(ctx, String(opts.handle || meta.handle || "@builder"), 984, 118, t.dim, `500 16px ${MONO}`, "right");
    }

    ctx.strokeStyle = t.line; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(96, 1212); ctx.lineTo(984, 1212); ctx.stroke();
    if (idx < 3) {
      const s = CAROUSEL_SLIDES[idx];
      txt(ctx, `${s.num} / 04 · ${s.label.toUpperCase()}`, 96, 1256, t.dim, `500 16px ${MONO}`);
      txt(ctx, `${s.num} / 04 · SWIPE →`, 984, 1256, t.brassBright, `600 17px ${MONO}`, "right");
    } else {
      txt(ctx, "Run it locally in 10s · zero uploads · github.com/DKAnord/git-wrapped", 540, 1256, t.dim, `500 15px ${MONO}`, "center");
    }
  }

  function drawCover(ctx, t, rep, opts, repoMap) {
    const meta = rep.meta || {}, tot = rep.totals || {}, str = rep.streaks || {}, arch = rep.archetype || {};
    const yoy = rep.yoy && typeof rep.yoy === "object" ? rep.yoy : null;
    const handle = String(opts.handle || meta.handle || "@builder").trim() || "@builder";
    const tagline = redactText(String(opts.tagline || "").trim() || arch.tagline || "Consistent craft, commit by commit.", repoMap, opts.hideRepos);
    txt(ctx, "YEAR IN REVIEW · ENGINEERING RECAP", 96, 208, t.dim, `600 16px ${MONO}`);
    ctx.font = `400 66px ${SERIF}`;
    txt(ctx, truncate(ctx, handle, 880), 96, 294, t.ink, ctx.font);
    txt(ctx, String(meta.year || 2026), 92, 468, t.brassBright, `400 168px ${SERIF}`);
    ctx.font = `600 16px ${MONO}`;
    pill(ctx, 96, 512, truncate(ctx, `ARCHETYPE · ${String(arch.name || "Steady Craftsperson").toUpperCase()}`, 790), t.brassBright, t.brassSoft, t.lineAccent, 46, 16);
    ctx.font = `400 30px ${SANS}`;
    wrapLines(ctx, tagline, 880, 2).forEach((ln, i) => txt(ctx, ln, 96, 620 + i * 42, t.muted, ctx.font));

    const peak = peakOf(rep);
    [
      ["COMMITS", fmtNum(tot.commits), `${tot.avgCommitsPerActiveDay || 0}/active day`, yoy && Number.isFinite(Number(yoy.commitsDeltaPct)) ? `${fmtDelta(yoy.commitsDeltaPct)} vs ${yoy.prevYear}` : ""],
      ["ACTIVE DAYS", fmtNum(tot.activeDays), `Peak ${tot.peakWeekday || "Mon"} ${String(tot.peakHour ?? "00").padStart(2, "0")}:00`, yoy && Number.isFinite(Number(yoy.activeDaysDeltaPct)) ? `${fmtDelta(yoy.activeDaysDeltaPct)} vs ${yoy.prevYear}` : ""],
      ["LONGEST STREAK", `${str.longest || 0}d`, `${tot.releaseTags || 0} release tags`, ""],
      ["PEAK MONTH", peak.label || "Jan", `${fmtNum(peak.commits)} commits`, ""],
    ].forEach(([l, v, sub, d], i) => {
      const tx = 96 + (i % 2) * 456, ty = 740 + Math.floor(i / 2) * 212;
      box(ctx, tx, ty, 432, 184, 22, t.tileBg, t.line, 1.2);
      txt(ctx, l, tx + 32, ty + 46, t.dim, `600 15px ${MONO}`);
      if (d) {
        const up = !d.startsWith("-"); ctx.font = `600 13px ${MONO}`;
        pill(ctx, tx + 400 - (ctx.measureText(d).width + 32), ty + 24, d, up ? t.emerald : t.copper, up ? t.emeraldSoft : t.copperSoft, up ? t.emerald : t.copper, 28, 13);
      }
      ctx.font = `400 66px ${SERIF}`; txt(ctx, truncate(ctx, v, 368), tx + 32, ty + 122, i === 0 ? t.brassBright : t.ink, ctx.font);
      ctx.font = `400 21px ${SANS}`; txt(ctx, truncate(ctx, sub, 368), tx + 32, ty + 158, t.muted, ctx.font);
    });
  }
  function drawVelocity(ctx, t, rep, opts, repoMap) {
    const monthly = Array.isArray(rep.monthly) ? rep.monthly : [], tot = rep.totals || {};
    const yoy = rep.yoy && typeof rep.yoy === "object" ? rep.yoy : null, prev = yoy && Array.isArray(yoy.monthlyPrev) ? yoy.monthlyPrev : null;
    txt(ctx, "Velocity & YoY", 96, 206, t.ink, `400 54px ${SERIF}`);
    txt(ctx, yoy ? `Monthly cadence compared against ${yoy.prevYear}` : "Monthly shipping cadence across the year", 96, 248, t.muted, `400 22px ${SANS}`);
    box(ctx, 96, 300, 888, 340, 22, t.tileBg, t.line, 1);
    const maxC = Math.max(1, ...monthly.map((m) => Number(m.commits) || 0)), maxV = Math.max(maxC, ...(prev ? prev.map((v) => Number(v) || 0) : [0]));
    const slotW = 824 / 12, baseY = 586;
    monthly.forEach((m, i) => {
      const sx = 128 + i * slotW, val = Number(m.commits) || 0;
      if (prev && Number(prev[i]) > 0) box(ctx, sx + 8, baseY - Math.max(6, (Number(prev[i]) / maxV) * 228), 18, Math.max(6, (Number(prev[i]) / maxV) * 228), 6, t.prevBar);
      const bw = prev ? 26 : 38, bx = prev ? sx + 28 : sx + (slotW - bw) / 2, h = Math.max(6, (val / maxV) * 228);
      box(ctx, bx, baseY - h, bw, h, 8, val === maxC && val > 0 ? t.brass : t.emerald);
      if (val === maxC && val > 0) txt(ctx, fmtNum(val), bx + bw / 2, baseY - h - 10, t.brassBright, `600 13px ${MONO}`, "center");
      txt(ctx, String(m.label || "").slice(0, 3), sx + slotW / 2, baseY + 28, t.dim, `500 14px ${MONO}`, "center");
    });
    if (prev) {
      box(ctx, 128, 324, 12, 12, 2, t.emerald); txt(ctx, String((rep.meta && rep.meta.year) || 2026), 148, 335, t.muted, `500 14px ${MONO}`);
      box(ctx, 218, 324, 12, 12, 2, t.prevBar); txt(ctx, String(yoy.prevYear), 238, 335, t.dim, `500 14px ${MONO}`);
    }
    const stats = yoy ? [
      ["COMMITS Δ", fmtDelta(yoy.commitsDeltaPct), (yoy.commitsDeltaPct || 0) >= 0], ["ACTIVE DAYS Δ", fmtDelta(yoy.activeDaysDeltaPct), (yoy.activeDaysDeltaPct || 0) >= 0],
      ["REPOS Δ", `${(yoy.reposDelta || 0) > 0 ? "+" : ""}${yoy.reposDelta || 0}`, (yoy.reposDelta || 0) >= 0], ["STREAK Δ", `${(yoy.streakDelta || 0) > 0 ? "+" : ""}${yoy.streakDelta || 0}d`, (yoy.streakDelta || 0) >= 0],
    ] : [
      ["ADDITIONS", `+${fmtCompact(tot.additions)}`, true], ["DELETIONS", `-${fmtCompact(tot.deletions)}`, false],
      ["AVG / DAY", String(tot.avgCommitsPerActiveDay || 0), true], ["FILES TOUCHED", fmtCompact(tot.netFilesChanged), true],
    ];
    box(ctx, 96, 668, 888, 124, 20, t.tileBg, t.lineAccent, 1.2);
    stats.forEach(([l, v, up], i) => { txt(ctx, l, 128 + i * 214, 708, t.dim, `600 13px ${MONO}`); txt(ctx, v, 128 + i * 214, 758, up ? t.emerald : t.copper, `400 38px ${SERIF}`); });
    txt(ctx, "BIGGEST SHIPPING DAYS", 96, 842, t.dim, `600 15px ${MONO}`);
    (Array.isArray(rep.biggestDays) ? rep.biggestDays : []).slice(0, 3).forEach((d, i) => {
      const dy = 866 + i * 108, repos = (Array.isArray(d.repos) ? d.repos : []).slice(0, 2).map((n, ri) => maskRepo(n, repoMap, ri, opts.hideRepos)).join(", ");
      box(ctx, 96, dy, 888, 92, 16, t.tileBg, t.line, 1);
      txt(ctx, d.date || "", 126, dy + 38, t.brassBright, `600 20px ${MONO}`);
      ctx.font = `400 18px ${SANS}`; txt(ctx, truncate(ctx, redactText(d.highlight || "", repoMap, opts.hideRepos) || repos || "High-output shipping day", 560), 126, dy + 69, t.muted, ctx.font);
      txt(ctx, `${fmtNum(d.commits)} commits`, 954, dy + 42, t.ink, `400 28px ${SERIF}`, "right");
      ctx.font = `500 14px ${MONO}`; txt(ctx, repos ? truncate(ctx, repos, 220) : `+${fmtCompact(d.additions)} / -${fmtCompact(d.deletions)}`, 954, dy + 69, t.dim, ctx.font, "right");
    });
  }

  function drawRhythm(ctx, t, rep) {
    const tot = rep.totals || {}, str = rep.streaks || {}, hm = Array.isArray(rep.heatmap) ? rep.heatmap : [];
    let hMax = Number(rep.heatmapMax) || 0;
    if (!hMax) hm.forEach((r) => (r || []).forEach((v) => { if (v > hMax) hMax = v; }));
    txt(ctx, "Rhythm & Craft", 96, 206, t.ink, `400 54px ${SERIF}`);
    txt(ctx, "When deep work happens, plus languages & work mix", 96, 248, t.muted, `400 22px ${SANS}`);
    box(ctx, 96, 286, 888, 290, 20, t.tileBg, t.line, 1);
    txt(ctx, "WEEKLY × HOURLY HEATMAP", 126, 322, t.dim, `600 13px ${MONO}`);
    txt(ctx, "Less", 806, 322, t.dim, `500 11px ${MONO}`, "right");
    t.heat.forEach((col, i) => box(ctx, 816 + i * 18, 311, 13, 13, 3, col));
    txt(ctx, "More", 914, 322, t.dim, `500 11px ${MONO}`);
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach((wd, r) => {
      txt(ctx, wd, 126, 359 + r * 27, t.dim, `500 13px ${MONO}`);
      for (let c = 0; c < 24; c++) {
        const v = Number((hm[r] || [])[c]) || 0;
        box(ctx, 178 + c * 32, 342 + r * 27, 29, 24, 4, t.heat[hMax <= 0 || v <= 0 ? 0 : Math.min(4, Math.ceil((v / hMax) * 4))]);
      }
    });
    [0, 6, 12, 18, 23].forEach((h) => txt(ctx, String(h).padStart(2, "0"), 182 + h * 32, 551, t.dim, `500 12px ${MONO}`));
    [["LONGEST", `${str.longest || 0}d`], ["CURRENT", `${str.current || 0}d`], ["WEEKEND", `${Math.round(Number(tot.weekendPct) || 0)}%`], ["LATE-NIGHT", `${Math.round(Number(tot.lateNightPct) || 0)}%`]].forEach(([l, v], i) => {
      const tx = 96 + i * 226;
      box(ctx, tx, 600, 210, 102, 16, t.tileBg, t.line, 1);
      txt(ctx, l, tx + 22, 636, t.dim, `600 13px ${MONO}`); txt(ctx, v, tx + 22, 684, i === 0 ? t.brassBright : t.ink, `400 38px ${SERIF}`);
    });
    txt(ctx, "TOP 4 LANGUAGES", 96, 756, t.dim, `600 15px ${MONO}`);
    (Array.isArray(rep.languages) ? rep.languages : []).slice(0, 4).forEach((l, i) => {
      const y = 796 + i * 52;
      ctx.font = `500 20px ${SANS}`; txt(ctx, truncate(ctx, l.name || "Other", 420), 96, y, t.ink, ctx.font);
      txt(ctx, `${Number(l.sharePct || 0).toFixed(1)}%`, 984, y, t.muted, `600 17px ${MONO}`, "right");
      box(ctx, 96, y + 10, 888, 12, 6, t.barTrack);
      box(ctx, 96, y + 10, Math.max(10, (888 * Math.min(100, Number(l.sharePct) || 0)) / 100), 12, 6, l.color || t.emerald);
    });
    txt(ctx, "WORK-TYPE MIX", 96, 1044, t.dim, `600 15px ${MONO}`);
    const work = (Array.isArray(rep.workTypes) ? rep.workTypes : []).filter((w) => (w.pct || 0) > 0);
    box(ctx, 96, 1064, 888, 28, 10, t.barTrack);
    ctx.save(); roundRect(ctx, 96, 1064, 888, 28, 10); ctx.clip();
    let wx = 96; const sumW = Math.max(1, work.reduce((a, w) => a + (Number(w.pct) || 0), 0));
    work.forEach((w) => { const sw = (888 * (Number(w.pct) || 0)) / sumW; ctx.fillStyle = w.color || t.emerald; ctx.fillRect(wx, 1064, sw + 1, 28); wx += sw; });
    ctx.restore();
    work.slice(0, 6).forEach((w, i) => {
      const lx = 96 + (i % 3) * 304, ly = 1126 + Math.floor(i / 3) * 38;
      box(ctx, lx, ly - 12, 14, 14, 4, w.color || t.emerald); txt(ctx, `${w.label || w.key} ${Math.round(Number(w.pct) || 0)}%`, lx + 24, ly, t.muted, `500 16px ${MONO}`);
    });
  }
  function drawPortfolio(ctx, t, rep, opts, repoMap) {
    const hide = Boolean(opts.hideRepos);
    txt(ctx, hide ? "Portfolio (Redacted)" : "Portfolio & Milestones", 96, 206, t.ink, `400 54px ${SERIF}`);
    txt(ctx, hide ? "Repository identifiers masked for safe sharing" : "Top repositories and release checkpoints", 96, 248, t.muted, `400 22px ${SANS}`);
    txt(ctx, "TOP 5 REPOSITORIES", 96, 304, t.dim, `600 15px ${MONO}`);
    (Array.isArray(rep.repos) ? rep.repos : []).slice(0, 5).forEach((r, i) => {
      const y = 326 + i * 96, m = Array.isArray(r.monthly) ? r.monthly : [], maxM = Math.max(1, ...m.map((v) => Number(v) || 0));
      box(ctx, 96, y, 888, 82, 16, t.tileBg, t.line, 1);
      ctx.font = `600 21px ${MONO}`; txt(ctx, truncate(ctx, maskRepo(r.name, repoMap, i, hide), 420), 126, y + 38, hide ? t.muted : t.ink, ctx.font);
      txt(ctx, `${r.topLanguage || "Mixed"} · ${fmtNum(r.commits)} commits (${Number(r.sharePct || 0).toFixed(0)}%)`, 126, y + 64, t.dim, `500 15px ${SANS}`);
      ctx.beginPath();
      for (let k = 0; k < 12; k++) { const px = 678 + (k / 11) * 270, py = y + 62 - ((Number(m[k]) || 0) / maxM) * 38; if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.strokeStyle = i === 0 ? t.brassBright : t.emerald; ctx.lineWidth = 3; ctx.stroke();
    });
    txt(ctx, "TOP RELEASE TAGS & MILESTONES", 96, 842, t.dim, `600 15px ${MONO}`);
    const allMs = Array.isArray(rep.milestones) ? rep.milestones : [];
    [...allMs.filter((m) => m.type === "tag"), ...allMs.filter((m) => m.type !== "tag")].slice(0, 4).forEach((ms, i) => {
      const tx = 96 + (i % 2) * 456, ty = 868 + Math.floor(i / 2) * 150, isTag = ms.type === "tag";
      box(ctx, tx, ty, 432, 132, 18, t.tileBg, isTag ? t.lineAccent : t.line, 1);
      pill(ctx, tx + 24, ty + 20, isTag ? "RELEASE" : "BURST", isTag ? t.brassBright : t.emerald, isTag ? t.brassSoft : t.emeraldSoft, isTag ? t.lineAccent : t.emerald, 24, 11);
      txt(ctx, ms.date || "", tx + 408, ty + 37, t.dim, `500 14px ${MONO}`, "right");
      ctx.font = `600 19px ${MONO}`; txt(ctx, truncate(ctx, redactText(ms.title || "Milestone", repoMap, hide), 384), tx + 24, ty + 80, t.ink, ctx.font);
      ctx.font = `400 15px ${SANS}`; txt(ctx, truncate(ctx, ms.repo ? maskRepo(ms.repo, repoMap, i, hide) : redactText(ms.detail || "", repoMap, hide), 384), tx + 24, ty + 109, t.muted, ctx.font);
    });
  }

  function drawCarouselSlide(canvas, report, options) {
    const ctx = canvas.getContext("2d");
    if (canvas.width !== 1080 || canvas.height !== 1350) { canvas.width = 1080; canvas.height = 1350; }
    const opts = options || {}, rep = report || {}, idx = Math.max(0, Math.min(3, Number(opts.slideIndex) || 0));
    const theme = CARD_THEMES[opts.theme === "light" ? "light" : "dark"], repoMap = buildRepoMap(rep);
    drawShell(ctx, theme, rep, opts, idx);
    [drawCover, drawVelocity, drawRhythm, drawPortfolio][idx](ctx, theme, rep, opts, repoMap);
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadCarouselPng(canvas, year, slideIndex) {
    const name = `git-wrapped-${year || 2026}-slide-${Math.max(0, Math.min(3, Number(slideIndex) || 0)) + 1}.png`;
    if (typeof canvas.toBlob === "function") canvas.toBlob((b) => { if (b) triggerDownload(b, name); }, "image/png");
    else { const a = document.createElement("a"); a.href = canvas.toDataURL("image/png"); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  }

  function downloadAllCarouselSlides(report, options) {
    const opts = options || {}, year = (report && report.meta && report.meta.year) || 2026;
    const off = document.createElement("canvas"); off.width = 1080; off.height = 1350;
    CAROUSEL_SLIDES.forEach((_, i) => setTimeout(() => {
      drawCarouselSlide(off, report, Object.assign({}, opts, { slideIndex: i }));
      downloadCarouselPng(off, year, i);
    }, i * 260));
  }

  function buildReadmeSvg(report, options) {
    const opts = options || {}, rep = report || {}, meta = rep.meta || {}, tot = rep.totals || {}, str = rep.streaks || {};
    const arch = rep.archetype || {}, year = meta.year || 2026, hide = Boolean(opts.hideRepos);
    const t = CARD_THEMES[opts.theme === "light" ? "light" : "dark"];
    const handle = String(opts.handle || meta.handle || "@builder").trim() || "@builder";
    const peak = peakOf(rep), yoy = rep.yoy && typeof rep.yoy === "object" ? rep.yoy : null;
    const kpis = [
      ["COMMITS", fmtNum(tot.commits)], ["ACTIVE DAYS", fmtNum(tot.activeDays)],
      ["STREAK", `${str.longest || 0}d`], ["PEAK MONTH", peak.label || "Jan"],
    ].map(([l, v], i) => {
      const x = 32 + i * 198;
      return `<rect x="${x}" y="86" width="184" height="68" rx="10" fill="${t.tileSolid}" stroke="${t.lineHex}"/>`
        + `<text x="${x + 14}" y="109" fill="${t.dim}" font-family="${escXml(MONO)}" font-size="10" font-weight="600">${escXml(l)}</text>`
        + `<text x="${x + 14}" y="140" fill="${i === 0 ? t.brassBright : t.ink}" font-family="${escXml(SERIF)}" font-size="25">${escXml(v)}</text>`;
    }).join("");

    const langs = (Array.isArray(rep.languages) ? rep.languages : []).slice(0, 4);
    const sumL = Math.max(1, langs.reduce((a, l) => a + (Number(l.sharePct) || 0), 0));
    let lx = 32;
    const barSegs = langs.map((l) => {
      const sw = Math.max(2, (460 * (Number(l.sharePct) || 0)) / sumL);
      const col = /^#[0-9a-fA-F]{6}$/.test(String(l.color || "")) ? l.color : t.emerald;
      const seg = `<rect x="${lx.toFixed(1)}" y="176" width="${sw.toFixed(1)}" height="10" fill="${col}"/>`;
      lx += sw; return seg;
    }).join("");
    const legend = langs.map((l, i) => {
      const col = /^#[0-9a-fA-F]{6}$/.test(String(l.color || "")) ? l.color : t.emerald;
      return `<circle cx="${37 + i * 116}" cy="204" r="4" fill="${col}"/>`
        + `<text x="${46 + i * 116}" y="208" fill="${t.muted}" font-family="${escXml(MONO)}" font-size="9.5">${escXml(String(l.name || "Other").slice(0, 10))} ${Math.round(Number(l.sharePct) || 0)}%</text>`;
    }).join("");

    const repos = (Array.isArray(rep.repos) ? rep.repos : []).slice(0, 2);
    const repoXml = hide
      ? `<text x="524" y="185" fill="${t.dim}" font-family="${escXml(MONO)}" font-size="10" font-weight="600">REPOSITORIES</text>`
        + `<text x="524" y="208" fill="${t.emerald}" font-family="${escXml(MONO)}" font-size="12">Privacy Mode · Repos Redacted</text>`
      : `<text x="524" y="181" fill="${t.dim}" font-family="${escXml(MONO)}" font-size="10" font-weight="600">TOP REPOS</text>`
        + repos.map((r, i) => `<text x="524" y="${199 + i * 16}" fill="${t.ink}" font-family="${escXml(MONO)}" font-size="11">${escXml(String(r.name || "repo").slice(0, 24))}</text>`
          + `<text x="808" y="${199 + i * 16}" text-anchor="end" fill="${t.emerald}" font-family="${escXml(MONO)}" font-size="11">${escXml(fmtNum(r.commits))}</text>`).join("");
    const yoyTxt = yoy && Number.isFinite(Number(yoy.commitsDeltaPct)) ? ` · ${escXml(fmtDelta(yoy.commitsDeltaPct))} vs ${escXml(yoy.prevYear || year - 1)}` : "";
    const aria = hide ? `Git Wrapped ${year} summary for ${handle}` : `Git Wrapped ${year} summary for ${handle}: ${fmtNum(tot.commits)} commits`;

    return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="240" viewBox="0 0 840 240" role="img" aria-label="${escXml(aria)}">`
      + `<defs><linearGradient id="gwBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${t.bgTop}"/><stop offset="100%" stop-color="${t.bgBottom}"/></linearGradient>`
      + `<clipPath id="gwLangClip"><rect x="32" y="176" width="460" height="10" rx="5"/></clipPath></defs>`
      + `<rect width="840" height="240" rx="18" fill="url(#gwBg)"/>`
      + `<rect x="12" y="12" width="816" height="216" rx="14" fill="${t.cardSolid}" stroke="${t.brass}" stroke-opacity="0.52" stroke-width="1.4"/>`
      + `<text x="32" y="42" fill="${t.brass}" font-family="${escXml(MONO)}" font-size="11" font-weight="600">GIT WRAPPED · ${escXml(year)}${yoyTxt}</text>`
      + `<text x="32" y="70" fill="${t.ink}" font-family="${escXml(SERIF)}" font-size="28">${escXml(handle.slice(0, 32))}</text>`
      + `<rect x="576" y="28" width="232" height="28" rx="14" fill="${t.brass}" fill-opacity="0.14" stroke="${t.brass}" stroke-opacity="0.5"/>`
      + `<text x="692" y="46" text-anchor="middle" fill="${t.brassBright}" font-family="${escXml(MONO)}" font-size="10" font-weight="600">${escXml(String(arch.name || "Steady Craftsperson").toUpperCase().slice(0, 26))}</text>`
      + `${kpis}<rect x="32" y="176" width="460" height="10" rx="5" fill="${t.trackHex}"/>`
      + `<g clip-path="url(#gwLangClip)">${barSegs}</g>${legend}${repoXml}</svg>`;
  }

  const downloadReadmeSvg = (svgText, year) => triggerDownload(new Blob([String(svgText || "")], { type: "image/svg+xml;charset=utf-8" }), `git-wrapped-${year || 2026}-readme.svg`);

  function buildLinkedInCaption(report, options) {
    const opts = options || {}, rep = report || {}, meta = rep.meta || {}, tot = rep.totals || {}, str = rep.streaks || {};
    const arch = rep.archetype || {}, year = meta.year || 2026, hide = Boolean(opts.hideRepos), peak = peakOf(rep);
    const repoMap = buildRepoMap(rep), yoy = rep.yoy && typeof rep.yoy === "object" ? rep.yoy : null;
    const langs = (Array.isArray(rep.languages) ? rep.languages : []).slice(0, 3).map((l) => l.name).filter(Boolean);
    const repos = (Array.isArray(rep.repos) ? rep.repos : []).slice(0, 3).map((r) => r.name).filter(Boolean);
    const yoyNote = yoy && Number.isFinite(Number(yoy.commitsDeltaPct)) ? ` (${fmtDelta(yoy.commitsDeltaPct)} vs ${yoy.prevYear || year - 1})` : "";
    const tag = redactText(String(opts.tagline || "").trim() || arch.tagline || "", repoMap, hide);
    const lines = [
      `My ${year} Git Wrapped: ${fmtNum(tot.commits)} commits across ${fmtNum(tot.activeDays)} active days${yoyNote}.`,
      "", `• Longest streak: ${str.longest || 0} days`, `• Peak month: ${peak.label || "Jan"} (${fmtNum(peak.commits)} commits)`,
      `• Archetype: ${arch.name || "Steady Craftsperson"}${tag ? ` — ${tag}` : ""}`,
    ];
    if (langs.length) lines.push(`• Top languages: ${langs.join(", ")}`);
    if (!hide && repos.length) lines.push(`• Top repositories: ${repos.join(", ")}`);
    lines.push("", "Generated 100% locally in my browser — zero uploads, zero external APIs.", "", "#GitWrapped #SoftwareEngineering #DeveloperExperience");
    return lines.join("\n");
  }

  const GREEK_LABELS = [
    "Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta",
    "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Omicron", "Pi",
    "Rho", "Sigma", "Tau", "Upsilon", "Phi", "Chi", "Psi", "Omega",
  ];

  function buildExportReport(report, options) {
    if (!report || typeof report !== "object") return report;
    const opts = options || {}, out = JSON.parse(JSON.stringify(report));
    if (!opts.hideRepos) return out;
    const rawNames = new Set();
    const addName = (n) => { const s = String(n || "").trim(); if (s && s !== "Multiple repos") rawNames.add(s); };
    (out.repos || []).forEach((r) => addName(r?.name));
    (out.monthly || []).forEach((m) => addName(m?.topRepo));
    Object.values(out.calendarDetails || {}).forEach((d) => (d?.repos || []).forEach(addName));
    (out.biggestDays || []).forEach((d) => (d?.repos || []).forEach(addName));
    (out.contributors || []).forEach((c) => addName(c?.topRepo));
    (out.milestones || []).forEach((m) => addName(m?.repo));
    const sorted = [...rawNames].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }) || (a < b ? -1 : a > b ? 1 : 0));
    const map = new Map(sorted.map((n, i) => [n, i < GREEK_LABELS.length ? `Project ${GREEK_LABELS[i]}` : `Project ${i + 1}`]));
    const mapRepo = (n) => { const s = String(n || "").trim(); return (!s || s === "Multiple repos") ? s : (map.get(s) || "Project Omega"); };
    const clean = (s) => redactText(s, map, true);
    out.meta = Object.assign({}, out.meta, {
      anonymized: true,
      title: clean(out.meta?.title || ""),
      authorScope: clean(out.meta?.authorScope || ""),
      warnings: Array.isArray(out.meta?.warnings) ? out.meta.warnings.map(clean) : [],
    });
    if (Array.isArray(out.repos)) out.repos.forEach((r) => {
      r.name = mapRepo(r.name);
      if (Array.isArray(r.topHighlights)) r.topHighlights = r.topHighlights.map(clean);
      if (Array.isArray(r.tags)) r.tags.forEach((t) => { if (t?.name) t.name = clean(t.name); if (t?.detail) t.detail = clean(t.detail); });
    });
    if (Array.isArray(out.monthly)) out.monthly.forEach((m) => { if (m.topRepo) m.topRepo = mapRepo(m.topRepo); if (m.highlight) m.highlight = clean(m.highlight); });
    Object.values(out.calendarDetails || {}).forEach((d) => { if (Array.isArray(d?.repos)) d.repos = d.repos.map(mapRepo); if (d?.highlight) d.highlight = clean(d.highlight); });
    if (Array.isArray(out.biggestDays)) out.biggestDays.forEach((d) => { if (Array.isArray(d.repos)) d.repos = d.repos.map(mapRepo); if (d.highlight) d.highlight = clean(d.highlight); });
    if (Array.isArray(out.contributors)) out.contributors.forEach((c) => { if (c.topRepo) c.topRepo = mapRepo(c.topRepo); });
    if (Array.isArray(out.milestones)) out.milestones.forEach((m) => { if (m.repo) m.repo = mapRepo(m.repo); if (m.title) m.title = clean(m.title); if (m.detail) m.detail = clean(m.detail); });
    return out;
  }

  GW.cardFormats = { CAROUSEL_SLIDES, drawCarouselSlide, downloadCarouselPng, downloadAllCarouselSlides, buildReadmeSvg, downloadReadmeSvg, buildLinkedInCaption, buildExportReport };
})(window);
