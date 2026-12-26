(function initApp(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const { readEmbeddedReport, bindLoaderModal, esc } = GW.loader;
  const { attachTooltips } = GW.charts;
  const { drawShareCard, downloadCardPng } = GW.card;
  const {
    drawCarouselSlide,
    downloadCarouselPng,
    downloadAllCarouselSlides,
    buildReadmeSvg,
    downloadReadmeSvg,
    buildLinkedInCaption,
    buildExportReport,
  } = GW.cardFormats || {};
  const { CHAPTER_META, renderAllChapters } = GW.chapters;
  const {
    animateKpis,
    initThemeToggle,
    wireVelocityDrilldown,
    wireCalendarDrilldown,
    wireReposPanel,
    closeRepoDrawer,
    wireMilestoneFilters,
  } = GW.interactive;

  const state = {
    report: null,
    baseReport: null,
    chapter: 0,
    overview: false,
    kpiAnimated: false,
    card: {
      theme: "dark",
      hideRepos: false,
      handle: "@builder",
      tagline: "",
      format: "card",
      slideIndex: 0,
    },
    ui: {
      showYoy: false,
      selectedMonth: null,
      selectedDate: null,
      repoQuery: "",
      repoSort: "commits",
      milestoneFilter: "all",
    },
  };

  let toastTimer = null;
  let calendarApi = null;

  const $ = (id) => document.getElementById(id);
  const showEl = (id, vis) => { const el = $(id); if (el) el.hidden = !vis; };
  const setAttrAll = (sel, attr, fn) => document.querySelectorAll(sel).forEach((el, i) => {
    const on = fn(el, i); el.classList.toggle("is-active", on); el.setAttribute(attr, String(on));
  });

  function showToast(msg) {
    const el = $("toast"); if (!el) return;
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
  }

  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); showToast(successMsg); return; }
    } catch { /* fallback below */ }
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); showToast(successMsg); }
    catch { showToast("Copy blocked by browser — select text manually"); }
    ta.remove();
  }

  function wireTablistKeys(container, selector, onSelect) {
    if (!container) return;
    container.addEventListener("keydown", (e) => {
      const tab = e.target.closest(selector);
      if (!tab) return;
      const tabs = Array.from(container.querySelectorAll(selector));
      const idx = tabs.indexOf(tab);
      if (idx < 0 || !tabs.length) return;
      const next = e.key === "ArrowRight" ? (idx + 1) % tabs.length
        : e.key === "ArrowLeft" ? (idx - 1 + tabs.length) % tabs.length
        : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
      if (next < 0) return;
      e.preventDefault(); e.stopPropagation();
      onSelect(tabs[next], next);
      tabs[next].focus();
    });
  }

  function buildProgressTabs() {
    const nav = $("topbar-progress"); if (!nav) return;
    nav.innerHTML = CHAPTER_META.map((ch, idx) =>
      `<button type="button" class="step-dot" role="tab" data-chapter-tab="${idx}" aria-selected="${idx === state.chapter}" tabindex="${idx === state.chapter ? 0 : -1}">${esc(ch.num)} ${esc(ch.short)}</button>`
    ).join("");
  }

  function updateChrome() {
    const total = CHAPTER_META.length, ch = CHAPTER_META[state.chapter];
    document.body.classList.toggle("mode-overview", state.overview);
    document.body.classList.toggle("mode-story", !state.overview);
    const toggle = $("mode-toggle"), toggleLabel = $("mode-toggle-label");
    if (toggle) toggle.setAttribute("aria-pressed", String(state.overview));
    if (toggleLabel) toggleLabel.textContent = state.overview ? "Story Deck" : "Full Overview";
    if ($("chapter-indicator")) $("chapter-indicator").textContent = `${state.chapter + 1} / ${total}`;
    if ($("chapter-name-hint")) $("chapter-name-hint").textContent = ch.title;
    if ($("progress-rail-fill")) $("progress-rail-fill").style.width = `${state.overview ? 100 : ((state.chapter + 1) / total) * 100}%`;
    if ($("prev-btn")) $("prev-btn").disabled = state.chapter <= 0;
    if ($("next-btn")) $("next-btn").disabled = state.chapter >= total - 1;
    document.querySelectorAll(".step-dot").forEach((btn, idx) => {
      btn.classList.toggle("is-active", !state.overview && idx === state.chapter);
      btn.classList.toggle("is-done", !state.overview && idx < state.chapter);
      btn.setAttribute("aria-selected", String(!state.overview && idx === state.chapter));
      btn.tabIndex = idx === state.chapter ? 0 : -1;
    });
    document.querySelectorAll(".chapter").forEach((sec, idx) => sec.classList.toggle("is-active", idx === state.chapter));
  }

  const cardOptions = () => ({ theme: state.card.theme, hideRepos: state.card.hideRepos, handle: state.card.handle, tagline: state.card.tagline });

  function redrawStudio() {
    if (!state.report) return;
    const opts = cardOptions();
    if (state.card.format === "card" && $("share-card-canvas")) drawShareCard($("share-card-canvas"), state.report, opts);
    if (state.card.format === "carousel" && $("carousel-canvas") && typeof drawCarouselSlide === "function") {
      drawCarouselSlide($("carousel-canvas"), state.report, { ...opts, slideIndex: state.card.slideIndex });
    }
    if (state.card.format === "svg" && $("readme-svg-preview") && typeof buildReadmeSvg === "function") {
      $("readme-svg-preview").innerHTML = buildReadmeSvg(state.report, opts);
    }
  }

  function syncStudioFormatUi() {
    const fmt = state.card.format;
    setAttrAll("[data-studio-format]", "aria-selected", (el) => {
      const on = el.getAttribute("data-studio-format") === fmt;
      el.tabIndex = on ? 0 : -1;
      return on;
    });
    showEl("studio-preview-card", fmt === "card");
    showEl("studio-preview-carousel", fmt === "carousel");
    showEl("studio-preview-svg", fmt === "svg");
    const dlCard = $("download-card-btn");
    if (dlCard) { dlCard.hidden = fmt === "svg"; dlCard.textContent = fmt === "carousel" ? "Download Slide PNG" : "Download PNG (1200×675)"; }
    showEl("download-all-slides-btn", fmt === "carousel");
    showEl("copy-svg-btn", fmt === "svg");
    showEl("download-svg-btn", fmt === "svg");
    document.querySelectorAll("[data-carousel-slide]").forEach((b) =>
      b.classList.toggle("is-active", Number(b.getAttribute("data-carousel-slide")) === state.card.slideIndex)
    );
    redrawStudio();
  }

  function goToChapter(index, { scroll = true } = {}) {
    state.chapter = Math.max(0, Math.min(CHAPTER_META.length - 1, index));
    if (state.overview) {
      const target = document.querySelector(`.chapter[data-chapter="${state.chapter}"]`);
      if (target && scroll) target.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (scroll) global.scrollTo({ top: 0, behavior: "smooth" });
    updateChrome(); redrawStudio();
  }

  function exportJson() {
    const payload = typeof buildExportReport === "function" ? buildExportReport(state.report, cardOptions()) : state.report;
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: `wrapped-${payload?.meta?.year || 2026}.json` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(state.card.hideRepos ? "Exported privacy-redacted wrapped.json locally" : "Exported wrapped.json locally");
    return payload;
  }

  function wireStudioControls() {
    document.querySelectorAll("[data-studio-format]").forEach((btn) =>
      btn.addEventListener("click", () => { state.card.format = btn.getAttribute("data-studio-format") || "card"; syncStudioFormatUi(); })
    );
    wireTablistKeys(document.querySelector(".studio-format-tabs"), "[data-studio-format]", (btn) => {
      state.card.format = btn.getAttribute("data-studio-format") || "card"; syncStudioFormatUi();
    });
    const themeBtns = document.querySelectorAll("[data-card-theme]");
    themeBtns.forEach((btn) => btn.addEventListener("click", () => {
      state.card.theme = btn.getAttribute("data-card-theme") === "light" ? "light" : "dark";
      themeBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
      redrawStudio();
    }));
    document.querySelectorAll("[data-carousel-slide]").forEach((btn) => btn.addEventListener("click", () => {
      state.card.slideIndex = Math.max(0, Math.min(3, Number(btn.getAttribute("data-carousel-slide")) || 0));
      syncStudioFormatUi();
    }));
    $("carousel-prev-btn")?.addEventListener("click", () => { state.card.slideIndex = (state.card.slideIndex + 3) % 4; syncStudioFormatUi(); });
    $("carousel-next-btn")?.addEventListener("click", () => { state.card.slideIndex = (state.card.slideIndex + 1) % 4; syncStudioFormatUi(); });
    $("card-handle-input")?.addEventListener("input", (e) => { state.card.handle = e.target.value; redrawStudio(); });
    $("card-tagline-input")?.addEventListener("input", (e) => { state.card.tagline = e.target.value; redrawStudio(); });
    $("card-privacy-toggle")?.addEventListener("change", (e) => { state.card.hideRepos = e.target.checked; redrawStudio(); });
    $("download-card-btn")?.addEventListener("click", () => {
      redrawStudio();
      if (state.card.format === "carousel" && typeof downloadCarouselPng === "function") {
        if ($("carousel-canvas")) downloadCarouselPng($("carousel-canvas"), state.report.meta.year, state.card.slideIndex);
        showToast(`Downloaded carousel slide ${state.card.slideIndex + 1} (1080×1350)`);
      } else if ($("share-card-canvas")) {
        downloadCardPng($("share-card-canvas"), state.report.meta.year);
        showToast("Downloaded 1200×675 PNG share card");
      }
    });
    $("download-all-slides-btn")?.addEventListener("click", () => {
      if (typeof downloadAllCarouselSlides !== "function") return;
      downloadAllCarouselSlides(state.report, cardOptions()); showToast("Exporting all 4 carousel slides...");
    });
    $("copy-svg-btn")?.addEventListener("click", () => {
      if (typeof buildReadmeSvg === "function") copyText(buildReadmeSvg(state.report, cardOptions()), "Copied README SVG markup");
    });
    $("download-svg-btn")?.addEventListener("click", () => {
      if (typeof buildReadmeSvg !== "function" || typeof downloadReadmeSvg !== "function") return;
      downloadReadmeSvg(buildReadmeSvg(state.report, cardOptions()), state.report.meta.year);
      showToast("Downloaded README SVG badge");
    });
    $("copy-caption-btn")?.addEventListener("click", () => {
      if (typeof buildLinkedInCaption === "function") copyText(buildLinkedInCaption(state.report, cardOptions()), "Copied LinkedIn caption");
    });
    $("download-json-btn")?.addEventListener("click", exportJson);
  }

  function resetUiForReport(nextReport) {
    state.report = nextReport;
    state.card.handle = nextReport.meta.handle || "@builder";
    state.card.tagline = "";
    Object.assign(state.ui, { showYoy: Boolean(nextReport.yoy), selectedMonth: null, selectedDate: null, repoQuery: "", repoSort: "commits", milestoneFilter: "all" });
    state.chapter = 0; state.kpiAnimated = false;
    closeRepoDrawer();
  }

  function renderStage(loaderController) {
    const stage = $("wrapped-stage"); if (!stage) return;
    stage.innerHTML = renderAllChapters(state.report, state.card, state.ui);
    stage.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => {
      const idx = Number.parseInt(b.getAttribute("data-goto"), 10); if (Number.isFinite(idx)) goToChapter(idx);
    }));
    stage.querySelectorAll("[data-open-loader]").forEach((b) => b.addEventListener("click", () => loaderController.open()));
    calendarApi = wireCalendarDrilldown(stage, state.report, state.ui);
    wireVelocityDrilldown(stage, state.report, state.ui, (date) => {
      state.ui.selectedDate = date; goToChapter(2); if (calendarApi) calendarApi.refreshCalendar();
    });
    wireReposPanel(stage, state.report, state.ui);
    wireMilestoneFilters(stage, state.report, state.ui);
    wireStudioControls(); updateChrome(); syncStudioFormatUi();
    if (!state.kpiAnimated) { animateKpis(stage); state.kpiAnimated = true; }
  }

  const isEditableTarget = (t) => Boolean(t && (/^(INPUT|TEXTAREA|SELECT)$/i.test(t.tagName || "") || t.isContentEditable));

  function bindGlobalEvents() {
    $("topbar-progress")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-chapter-tab]");
      if (btn && Number.isFinite(Number(btn.getAttribute("data-chapter-tab")))) goToChapter(Number(btn.getAttribute("data-chapter-tab")));
    });
    wireTablistKeys($("topbar-progress"), "[data-chapter-tab]", (btn) => {
      const idx = Number(btn.getAttribute("data-chapter-tab")); if (Number.isFinite(idx)) goToChapter(idx);
    });
    $("prev-btn")?.addEventListener("click", () => goToChapter(state.chapter - 1));
    $("next-btn")?.addEventListener("click", () => goToChapter(state.chapter + 1));
    $("mode-toggle")?.addEventListener("click", () => {
      state.overview = !state.overview; updateChrome(); redrawStudio();
      if (state.overview) global.scrollTo({ top: 0, behavior: "smooth" });
    });
    $("print-btn")?.addEventListener("click", () => { redrawStudio(); global.print(); });
    document.addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isEditableTarget(e.target)) return;
      if (($("loader-modal") && !$("loader-modal").hidden) || ($("repo-drawer") && !$("repo-drawer").hidden)) return;
      if (/^[1-7]$/.test(e.key)) { e.preventDefault(); goToChapter(Number(e.key) - 1); return; }
      if (state.overview) return;
      if (e.key === "ArrowRight") { e.preventDefault(); goToChapter(state.chapter + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); goToChapter(state.chapter - 1); }
      else if (e.key === " " && !/^(BUTTON|A)$/i.test(e.target?.tagName || "")) {
        e.preventDefault(); goToChapter(state.chapter + (e.shiftKey ? -1 : 1));
      }
    });
    let startX = 0, startY = 0;
    const stage = $("wrapped-stage");
    stage?.addEventListener("touchstart", (e) => {
      if (!state.overview && e.touches.length === 1) { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }
    }, { passive: true });
    stage?.addEventListener("touchend", (e) => {
      if (state.overview || !e.changedTouches.length || isEditableTarget(e.target)) return;
      const dx = e.changedTouches[0].clientX - startX, dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.5) goToChapter(state.chapter + (dx < 0 ? 1 : -1));
    }, { passive: true });
    attachTooltips(stage);
    attachTooltips($("repo-drawer"));
  }

  function boot() {
    try { state.baseReport = readEmbeddedReport(); resetUiForReport(state.baseReport); }
    catch (err) {
      if ($("wrapped-stage")) $("wrapped-stage").innerHTML = `<div class="error-banner">Failed to load report data: ${esc(err.message)}</div>`;
      return;
    }
    state.card.theme = initThemeToggle($("theme-toggle"), (nextTheme) => {
      state.card.theme = nextTheme;
      document.querySelectorAll("[data-card-theme]").forEach((b) => b.classList.toggle("is-active", b.getAttribute("data-card-theme") === nextTheme));
      redrawStudio();
    });
    buildProgressTabs();
    const loaderController = bindLoaderModal({
      onLoad(nextReport, label) { resetUiForReport(nextReport); renderStage(loaderController); showToast(`Loaded ${label} (${nextReport.totals.commits} commits)`); },
      onReset() { resetUiForReport(state.baseReport); renderStage(loaderController); showToast("Restored embedded report"); },
    });
    bindGlobalEvents(); renderStage(loaderController);
  }

  GW.app = { exportJson, getState: () => state };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
