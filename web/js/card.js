(function initCard(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const { fmtNum } = GW.loader;

  const THEMES = {
    dark: {
      bgTop: "#090b0a",
      bgBottom: "#121714",
      glowBrass: "rgba(220, 169, 93, 0.22)",
      glowEmerald: "rgba(69, 188, 141, 0.18)",
      cardBg: "rgba(19, 23, 21, 0.90)",
      line: "rgba(241, 237, 226, 0.12)",
      lineAccent: "rgba(220, 169, 93, 0.55)",
      ink: "#f1ede2",
      muted: "#b8b2a4",
      dim: "#8f8a7d",
      brass: "#dca95d",
      brassBright: "#ecc480",
      emerald: "#45bc8d",
      emeraldSoft: "rgba(69, 188, 141, 0.16)",
      brassSoft: "rgba(220, 169, 93, 0.16)",
      tileBg: "rgba(12, 15, 14, 0.65)",
      barTrack: "rgba(241, 237, 226, 0.10)",
    },
    light: {
      bgTop: "#f5f1e7",
      bgBottom: "#e9e2d3",
      glowBrass: "rgba(181, 128, 42, 0.14)",
      glowEmerald: "rgba(28, 124, 87, 0.12)",
      cardBg: "rgba(255, 252, 245, 0.92)",
      line: "rgba(20, 25, 23, 0.12)",
      lineAccent: "rgba(154, 108, 39, 0.50)",
      ink: "#151a17",
      muted: "#4d524c",
      dim: "#6c7069",
      brass: "#9a6c27",
      brassBright: "#855a1c",
      emerald: "#1c7c57",
      emeraldSoft: "rgba(28, 124, 87, 0.12)",
      brassSoft: "rgba(154, 108, 39, 0.12)",
      tileBg: "rgba(235, 228, 212, 0.55)",
      barTrack: "rgba(20, 25, 23, 0.10)",
    },
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function truncate(ctx, text, maxW) {
    const str = String(text || "");
    if (ctx.measureText(str).width <= maxW) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(`${out}...`).width > maxW) {
      out = out.slice(0, -1);
    }
    return `${out}...`;
  }

  function drawShareCard(canvas, report, options) {
    const ctx = canvas.getContext("2d");
    const W = 1200;
    const H = 675;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }

    const theme = THEMES[options.theme === "light" ? "light" : "dark"];
    const hideRepos = Boolean(options.hideRepos);
    const displayHandle = (options.handle || report.meta.handle || "@builder").trim() || "@builder";

    // Backdrop gradient + ambient glows
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, theme.bgTop);
    bg.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const g1 = ctx.createRadialGradient(180, 90, 20, 180, 90, 520);
    g1.addColorStop(0, theme.glowBrass);
    g1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(1040, 560, 20, 1040, 560, 480);
    g2.addColorStop(0, theme.glowEmerald);
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Subtle dot grid
    ctx.fillStyle = theme.line;
    for (let x = 44; x < W; x += 48) {
      for (let y = 44; y < H; y += 48) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    // Main frame card
    roundRect(ctx, 42, 38, W - 84, H - 76, 22);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.lineAccent;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Header row
    ctx.fillStyle = theme.brass;
    ctx.font = '600 14px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillText(`GIT WRAPPED · ${report.meta.year}`, 84, 96);

    if (hideRepos) {
      roundRect(ctx, 900, 74, 214, 32, 16);
      ctx.fillStyle = theme.emeraldSoft;
      ctx.fill();
      ctx.strokeStyle = theme.emerald;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = theme.emerald;
      ctx.font = '600 12px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.textAlign = "center";
      ctx.fillText("PRIVACY MODE ACTIVE", 1007, 94);
      ctx.textAlign = "left";
    } else {
      ctx.fillStyle = theme.dim;
      ctx.font = '500 14px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.textAlign = "right";
      ctx.fillText(`${report.totals.repos} repos · ${report.meta.timezone}`, 1116, 96);
      ctx.textAlign = "left";
    }

    // Title + Handle + Archetype pill
    ctx.fillStyle = theme.ink;
    ctx.font = '400 58px Georgia, "Palatino Linotype", serif';
    ctx.fillText(truncate(ctx, displayHandle, 760), 84, 166);

    ctx.fillStyle = theme.muted;
    ctx.font = '400 21px ui-sans-serif, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(`${report.archetype.tagline}`, 84, 206);

    const pillLabel = `ARCHETYPE · ${report.archetype.name.toUpperCase()}`;
    ctx.font = '600 13px ui-monospace, "SF Mono", Menlo, monospace';
    const pillW = Math.min(460, ctx.measureText(pillLabel).width + 36);
    roundRect(ctx, 84, 226, pillW, 34, 17);
    ctx.fillStyle = theme.brassSoft;
    ctx.fill();
    ctx.strokeStyle = theme.lineAccent;
    ctx.stroke();
    ctx.fillStyle = theme.brassBright;
    ctx.fillText(pillLabel, 102, 248);

    // 4 KPI Tiles
    const peakMonth = report.monthly.reduce((b, m) => (m.commits > b.commits ? m : b), report.monthly[0] || { label: "Jan", commits: 0 });
    const kpis = [
      { label: "COMMITS", value: fmtNum(report.totals.commits), sub: `${report.totals.avgCommitsPerActiveDay}/active day` },
      { label: "ACTIVE DAYS", value: fmtNum(report.totals.activeDays), sub: `Peak ${report.totals.peakWeekday} ${report.totals.peakHour}:00` },
      { label: "LONGEST STREAK", value: `${report.streaks.longest}d`, sub: `${report.totals.releaseTags} release tags` },
      { label: "PEAK MONTH", value: peakMonth.label, sub: `${fmtNum(peakMonth.commits)} commits` },
    ];
    const tileW = 246;
    const tileGap = 16;
    kpis.forEach((k, idx) => {
      const tx = 84 + idx * (tileW + tileGap);
      const ty = 286;
      roundRect(ctx, tx, ty, tileW, 110, 14);
      ctx.fillStyle = theme.tileBg;
      ctx.fill();
      ctx.strokeStyle = theme.line;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = theme.dim;
      ctx.font = '600 12px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillText(k.label, tx + 20, ty + 30);

      ctx.fillStyle = idx === 0 ? theme.brassBright : theme.ink;
      ctx.font = '400 38px Georgia, "Palatino Linotype", serif';
      ctx.fillText(k.value, tx + 20, ty + 74);

      ctx.fillStyle = theme.muted;
      ctx.font = '400 14px ui-sans-serif, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText(k.sub, tx + 20, ty + 96);
    });

    // Bottom Left: Top Languages
    ctx.fillStyle = theme.dim;
    ctx.font = '600 12px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillText("TOP LANGUAGES", 84, 434);
    const langs = report.languages.slice(0, 3);
    langs.forEach((lang, idx) => {
      const y = 462 + idx * 38;
      ctx.fillStyle = theme.ink;
      ctx.font = '500 15px ui-sans-serif, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText(lang.name, 84, y);
      ctx.fillStyle = theme.muted;
      ctx.font = '500 13px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.textAlign = "right";
      ctx.fillText(`${lang.sharePct.toFixed(1)}%`, 420, y);
      ctx.textAlign = "left";
      roundRect(ctx, 84, y + 8, 336, 9, 4.5);
      ctx.fillStyle = theme.barTrack;
      ctx.fill();
      roundRect(ctx, 84, y + 8, Math.max(8, (336 * Math.min(100, lang.sharePct)) / 100), 9, 4.5);
      ctx.fillStyle = lang.color || theme.emerald;
      ctx.fill();
    });

    // Bottom Middle: Top Repositories (respects privacy toggle)
    ctx.fillStyle = theme.dim;
    ctx.font = '600 12px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillText(hideRepos ? "PORTFOLIO (REDACTED)" : "TOP REPOSITORIES", 464, 434);
    const repos = report.repos.slice(0, 3);
    repos.forEach((repo, idx) => {
      const y = 462 + idx * 38;
      const label = hideRepos ? `Private Repo #${idx + 1}` : repo.name;
      ctx.fillStyle = hideRepos ? theme.muted : theme.ink;
      ctx.font = '500 15px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillText(truncate(ctx, label, 225), 464, y);
      ctx.fillStyle = theme.emerald;
      ctx.textAlign = "right";
      ctx.fillText(`${repo.commits} (${repo.sharePct.toFixed(0)}%)`, 774, y);
      ctx.textAlign = "left";
    });

    // Bottom Right: 12-Month Velocity Mini Bars
    ctx.fillStyle = theme.dim;
    ctx.font = '600 12px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillText("MONTHLY RHYTHM", 818, 434);
    const maxM = Math.max(1, ...report.monthly.map((m) => m.commits));
    const bx0 = 818;
    const byBase = 554;
    const maxBH = 92;
    report.monthly.forEach((m, i) => {
      const h = Math.max(5, (m.commits / maxM) * maxBH);
      const x = bx0 + i * 25;
      roundRect(ctx, x, byBase - h, 18, h, 4);
      ctx.fillStyle = m.commits === maxM ? theme.brass : theme.emerald;
      ctx.fill();
      if (i % 3 === 0) {
        ctx.fillStyle = theme.dim;
        ctx.font = '500 10px ui-monospace, "SF Mono", Menlo, monospace';
        ctx.fillText(m.label.slice(0, 1), x + 5, byBase + 16);
      }
    });

    // Footer divider & attribution
    ctx.strokeStyle = theme.line;
    ctx.beginPath();
    ctx.moveTo(84, 588);
    ctx.lineTo(1116, 588);
    ctx.stroke();

    ctx.fillStyle = theme.dim;
    ctx.font = '500 13px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillText("git-wrapped · zero-dependency · 100% local & offline", 84, 616);
    ctx.textAlign = "right";
    ctx.fillStyle = theme.brass;
    ctx.fillText(`${report.meta.year} YEAR IN REVIEW`, 1116, 616);
    ctx.textAlign = "left";
  }

  function downloadCardPng(canvas, year) {
    const filename = `git-wrapped-${year || 2026}.png`;
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, "image/png");
    } else {
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  }

  GW.card = { drawShareCard, downloadCardPng };
})(window);
