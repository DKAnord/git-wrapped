(function initCard(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const fmtNum = (n) => (GW.loader && GW.loader.fmtNum ? GW.loader.fmtNum(n) : String(Math.round(Number(n) || 0)));

  const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';
  const SANS = 'ui-sans-serif, -apple-system, "Segoe UI", sans-serif';
  const SERIF = 'Georgia, "Palatino Linotype", serif';

  const CARD_THEMES = {
    dark: {
      bgTop: "#090b0a", bgBottom: "#121714",
      glowBrass: "rgba(220, 169, 93, 0.22)", glowEmerald: "rgba(69, 188, 141, 0.18)",
      cardBg: "rgba(19, 23, 21, 0.92)", cardSolid: "#131715",
      line: "rgba(241, 237, 226, 0.13)", lineHex: "#2e3330", lineAccent: "rgba(220, 169, 93, 0.56)",
      ink: "#f4f0e6", muted: "#c2bcb0", dim: "#9c978a",
      brass: "#e0ad5f", brassBright: "#f1ca87", emerald: "#4ac797", copper: "#e08763",
      emeraldSoft: "rgba(74, 199, 151, 0.16)", brassSoft: "rgba(224, 173, 95, 0.16)", copperSoft: "rgba(224, 135, 99, 0.16)",
      tileBg: "rgba(12, 15, 14, 0.68)", tileSolid: "#0c0f0e",
      barTrack: "rgba(241, 237, 226, 0.12)", trackHex: "#2a2f2c", prevBar: "rgba(194, 188, 176, 0.30)",
      heat: ["#1c211f", "#1e4437", "#266e54", "#35a179", "#e0ad5f"],
    },
    light: {
      bgTop: "#f6f2e8", bgBottom: "#e9e2d2",
      glowBrass: "rgba(154, 108, 39, 0.13)", glowEmerald: "rgba(27, 122, 85, 0.11)",
      cardBg: "rgba(255, 253, 248, 0.94)", cardSolid: "#fffdf8",
      line: "rgba(21, 26, 23, 0.13)", lineHex: "#d9d2c4", lineAccent: "rgba(145, 99, 31, 0.50)",
      ink: "#151a17", muted: "#4a5049", dim: "#5c625b",
      brass: "#91631f", brassBright: "#7a5116", emerald: "#176e4c", copper: "#a64c2d",
      emeraldSoft: "rgba(23, 110, 76, 0.12)", brassSoft: "rgba(145, 99, 31, 0.12)", copperSoft: "rgba(166, 76, 45, 0.12)",
      tileBg: "rgba(237, 231, 217, 0.68)", tileSolid: "#efe9dc",
      barTrack: "rgba(21, 26, 23, 0.11)", trackHex: "#dfd8c8", prevBar: "rgba(74, 80, 73, 0.25)",
      heat: ["#e7e0d2", "#b9decb", "#77be9e", "#2b8a64", "#91631f"],
    },
  };

  function roundRect(ctx, x, y, w, h, r) {
    const rw = Math.max(0, w);
    const rh = Math.max(0, h);
    const rad = Math.max(0, Math.min(r, rw / 2, rh / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + rw, y, x + rw, y + rh, rad);
    ctx.arcTo(x + rw, y + rh, x, y + rh, rad);
    ctx.arcTo(x, y + rh, x, y, rad);
    ctx.arcTo(x, y, x + rw, y, rad);
    ctx.closePath();
  }

  function truncate(ctx, text, maxW) {
    const str = String(text || "");
    if (maxW <= 0) return "";
    if (ctx.measureText(str).width <= maxW) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1);
    return `${out}…`;
  }

  function box(ctx, x, y, w, h, r, fill, stroke, lw = 1) {
    roundRect(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  function txt(ctx, text, x, y, fill, font, align = "left") {
    ctx.fillStyle = fill;
    ctx.font = font;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    if (align !== "left") ctx.textAlign = "left";
  }

  function pill(ctx, x, y, label, fg, bg, stroke, h = 30) {
    ctx.font = `600 12px ${MONO}`;
    const w = ctx.measureText(label).width + 28;
    box(ctx, x, y, w, h, h / 2, bg, stroke, 1);
    txt(ctx, label, x + 14, y + h / 2 + 4, fg, `600 12px ${MONO}`);
    return w;
  }

  function redactRepoNames(text, repos, hide) {
    let out = String(text || "");
    if (!hide || !out) return out;
    const entries = (Array.isArray(repos) ? repos : [])
      .map((r, i) => [String((r && r.name) || ""), `Private Repo #${i + 1}`])
      .filter(([raw]) => raw.length >= 2)
      .sort((a, b) => b[0].length - a[0].length);
    for (const [raw, mask] of entries) {
      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`(?<![A-Za-z0-9_-])${escaped}(?![A-Za-z0-9_-])`, "gi"), mask);
    }
    return out;
  }

  function drawShareCard(canvas, report, options) {
    const ctx = canvas.getContext("2d");
    const W = 1200;
    const H = 675;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }

    const opts = options || {};
    const rep = report || {};
    const meta = rep.meta || {};
    const totals = rep.totals || {};
    const streaks = rep.streaks || {};
    const arch = rep.archetype || {};
    const monthly = Array.isArray(rep.monthly) ? rep.monthly : [];
    const yoy = rep.yoy && typeof rep.yoy === "object" ? rep.yoy : null;
    const year = meta.year || 2026;
    const theme = CARD_THEMES[opts.theme === "light" ? "light" : "dark"];
    const hideRepos = Boolean(opts.hideRepos);
    const displayHandle = String(opts.handle || meta.handle || "@builder").trim() || "@builder";
    const rawTagline = String(opts.tagline || "").trim() || arch.tagline || "Consistent craft, commit by commit.";
    const tagline = redactRepoNames(rawTagline, rep.repos, hideRepos);

    // Backdrop gradient, ambient glows, editorial dot grid
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, theme.bgTop);
    bg.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const g1 = ctx.createRadialGradient(180, 90, 20, 180, 90, 520);
    g1.addColorStop(0, theme.glowBrass); g1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(1040, 560, 20, 1040, 560, 480);
    g2.addColorStop(0, theme.glowEmerald); g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = theme.line;
    for (let x = 44; x < W; x += 48) for (let y = 44; y < H; y += 48) ctx.fillRect(x, y, 1.5, 1.5);

    box(ctx, 42, 38, W - 84, H - 76, 22, theme.cardBg, theme.lineAccent, 1.6);

    // Header row: eyebrow + optional YoY delta pill + privacy/meta indicator
    const eyebrow = `GIT WRAPPED · ${year}`;
    txt(ctx, eyebrow, 84, 96, theme.brass, `600 14px ${MONO}`);
    if (yoy && Number.isFinite(Number(yoy.commitsDeltaPct))) {
      const delta = Math.round(Number(yoy.commitsDeltaPct));
      const isUp = delta >= 0;
      const ebW = ctx.measureText(eyebrow).width;
      pill(ctx, 102 + ebW, 76, `${delta > 0 ? "+" : ""}${delta}% vs ${yoy.prevYear || year - 1}`,
        isUp ? theme.emerald : theme.copper, isUp ? theme.emeraldSoft : theme.copperSoft, isUp ? theme.emerald : theme.copper, 28);
    }

    if (hideRepos) {
      ctx.font = `600 12px ${MONO}`;
      const pw = ctx.measureText("PRIVACY MODE ACTIVE").width + 28;
      pill(ctx, 1116 - pw, 74, "PRIVACY MODE ACTIVE", theme.emerald, theme.emeraldSoft, theme.emerald, 32);
    } else {
      txt(ctx, `${totals.repos || 0} repos · ${meta.timezone || "UTC"}`, 1116, 96, theme.dim, `500 14px ${MONO}`, "right");
    }

    // Handle, tagline & archetype pill
    ctx.font = `400 58px ${SERIF}`;
    txt(ctx, truncate(ctx, displayHandle, 980), 84, 166, theme.ink, ctx.font);
    ctx.font = `400 20px ${SANS}`;
    txt(ctx, truncate(ctx, tagline, 1020), 84, 204, theme.muted, ctx.font);

    ctx.font = `600 13px ${MONO}`;
    const archLabel = truncate(ctx, `ARCHETYPE · ${String(arch.name || "Steady Craftsperson").toUpperCase()}`, 444);
    const pillW = ctx.measureText(archLabel).width + 36;
    box(ctx, 84, 224, pillW, 34, 17, theme.brassSoft, theme.lineAccent, 1);
    txt(ctx, archLabel, 102, 246, theme.brassBright, `600 13px ${MONO}`);

    // 4 KPI Tiles
    const peak = monthly.reduce((b, m) => ((m.commits || 0) > (b.commits || 0) ? m : b), monthly[0] || { label: "Jan", commits: 0 });
    const kpis = [
      { label: "COMMITS", value: fmtNum(totals.commits), sub: `${totals.avgCommitsPerActiveDay || 0}/active day` },
      { label: "ACTIVE DAYS", value: fmtNum(totals.activeDays), sub: `Peak ${totals.peakWeekday || "Mon"} ${String(totals.peakHour ?? "00").padStart(2, "0")}:00` },
      { label: "LONGEST STREAK", value: `${streaks.longest || 0}d`, sub: `${totals.releaseTags || 0} release tags` },
      { label: "PEAK MONTH", value: peak.label || "Jan", sub: `${fmtNum(peak.commits)} commits` },
    ];
    kpis.forEach((k, i) => {
      const tx = 84 + i * 262;
      box(ctx, tx, 286, 246, 110, 14, theme.tileBg, theme.line, 1);
      txt(ctx, k.label, tx + 20, 316, theme.dim, `600 12px ${MONO}`);
      ctx.font = `400 38px ${SERIF}`;
      txt(ctx, truncate(ctx, k.value, 210), tx + 20, 360, i === 0 ? theme.brassBright : theme.ink, ctx.font);
      ctx.font = `400 14px ${SANS}`;
      txt(ctx, truncate(ctx, k.sub, 210), tx + 20, 382, theme.muted, ctx.font);
    });

    // Bottom Left: Top Languages
    txt(ctx, "TOP LANGUAGES", 84, 434, theme.dim, `600 12px ${MONO}`);
    (Array.isArray(rep.languages) ? rep.languages : []).slice(0, 3).forEach((lang, i) => {
      const y = 462 + i * 38;
      ctx.font = `500 15px ${SANS}`;
      txt(ctx, truncate(ctx, lang.name || "Other", 240), 84, y, theme.ink, ctx.font);
      txt(ctx, `${Number(lang.sharePct || 0).toFixed(1)}%`, 420, y, theme.muted, `500 13px ${MONO}`, "right");
      box(ctx, 84, y + 8, 336, 9, 4.5, theme.barTrack);
      box(ctx, 84, y + 8, Math.max(8, (336 * Math.min(100, Number(lang.sharePct) || 0)) / 100), 9, 4.5, lang.color || theme.emerald);
    });

    // Bottom Middle: Top Repositories (strictly redacted in Privacy Mode)
    txt(ctx, hideRepos ? "PORTFOLIO (REDACTED)" : "TOP REPOSITORIES", 464, 434, theme.dim, `600 12px ${MONO}`);
    (Array.isArray(rep.repos) ? rep.repos : []).slice(0, 3).forEach((repo, i) => {
      const y = 462 + i * 38;
      ctx.font = `500 15px ${MONO}`;
      txt(ctx, truncate(ctx, hideRepos ? `Private Repo #${i + 1}` : repo.name || "repository", 210), 464, y, hideRepos ? theme.muted : theme.ink, ctx.font);
      txt(ctx, `${fmtNum(repo.commits)} (${Number(repo.sharePct || 0).toFixed(0)}%)`, 774, y, theme.emerald, `500 15px ${MONO}`, "right");
    });

    // Bottom Right: 12-Month Rhythm Bars (+ optional YoY ghost bars)
    txt(ctx, "MONTHLY RHYTHM", 818, 434, theme.dim, `600 12px ${MONO}`);
    const prev = yoy && Array.isArray(yoy.monthlyPrev) ? yoy.monthlyPrev : null;
    const maxCurr = Math.max(1, ...monthly.map((m) => Number(m.commits) || 0));
    const maxAll = Math.max(maxCurr, ...(prev ? prev.map((v) => Number(v) || 0) : [0]));
    monthly.forEach((m, i) => {
      const x = 818 + i * 25;
      const cur = Number(m.commits) || 0;
      if (prev && Number(prev[i]) > 0) {
        const ph = Math.max(3, (Number(prev[i]) / maxAll) * 92);
        box(ctx, x, 554 - ph, 18, ph, 3, theme.prevBar);
      }
      const h = Math.max(4, (cur / maxAll) * 92);
      box(ctx, x + (prev ? 3 : 0), 554 - h, prev ? 12 : 18, h, 3.5, cur === maxCurr && cur > 0 ? theme.brass : theme.emerald);
      if (i % 3 === 0) txt(ctx, String(m.label || "").slice(0, 1), x + 5, 570, theme.dim, `500 10px ${MONO}`);
    });

    // Footer divider & attribution
    ctx.strokeStyle = theme.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(84, 588); ctx.lineTo(1116, 588); ctx.stroke();
    txt(ctx, "git-wrapped · zero-dependency · 100% local & offline", 84, 616, theme.dim, `500 13px ${MONO}`);
    txt(ctx, `${year} YEAR IN REVIEW`, 1116, 616, theme.brass, `500 13px ${MONO}`, "right");
  }

  function downloadCardPng(canvas, year) {
    const filename = `git-wrapped-${year || 2026}.png`;
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, "image/png");
    } else {
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png"); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
    }
  }

  GW.card = { CARD_THEMES, roundRect, truncate, redactRepoNames, drawShareCard, downloadCardPng };
})(window);
