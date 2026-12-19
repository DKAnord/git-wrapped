(function initApp(global) {
  "use strict";
  const GW = (global.GW = global.GW || {});
  const { readEmbeddedReport, bindLoaderModal, esc } = GW.loader;
  const { attachTooltips } = GW.charts;
  const { drawShareCard, downloadCardPng } = GW.card;
  const { CHAPTER_META, renderAllChapters } = GW.chapters;

  const state = {
    report: null,
    baseReport: null,
    chapter: 0,
    overview: false,
    card: {
      theme: "dark",
      hideRepos: false,
      handle: "@builder",
    },
  };

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  function buildProgressTabs() {
    const nav = document.getElementById("topbar-progress");
    if (!nav) return;
    nav.innerHTML = CHAPTER_META.map((ch, idx) => `
      <button type="button" class="step-dot" role="tab" data-chapter-tab="${idx}" aria-selected="${idx === state.chapter}">
        ${esc(ch.num)} ${esc(ch.short)}
      </button>
    `).join("");
  }

  function updateChrome() {
    const total = CHAPTER_META.length;
    const ch = CHAPTER_META[state.chapter];
    document.body.classList.toggle("mode-overview", state.overview);
    document.body.classList.toggle("mode-story", !state.overview);

    const toggle = document.getElementById("mode-toggle");
    const toggleLabel = document.getElementById("mode-toggle-label");
    if (toggle) toggle.setAttribute("aria-pressed", String(state.overview));
    if (toggleLabel) toggleLabel.textContent = state.overview ? "Story Deck" : "Full Overview";

    const ind = document.getElementById("chapter-indicator");
    const hint = document.getElementById("chapter-name-hint");
    if (ind) ind.textContent = `${state.chapter + 1} / ${total}`;
    if (hint) hint.textContent = ch.title;

    const rail = document.getElementById("progress-rail-fill");
    if (rail) rail.style.width = `${state.overview ? 100 : ((state.chapter + 1) / total) * 100}%`;

    const prev = document.getElementById("prev-btn");
    const next = document.getElementById("next-btn");
    if (prev) prev.disabled = state.chapter <= 0;
    if (next) next.disabled = state.chapter >= total - 1;

    document.querySelectorAll(".step-dot").forEach((btn, idx) => {
      btn.classList.toggle("is-active", !state.overview && idx === state.chapter);
      btn.classList.toggle("is-done", !state.overview && idx < state.chapter);
      btn.setAttribute("aria-selected", String(!state.overview && idx === state.chapter));
    });

    document.querySelectorAll(".chapter").forEach((sec, idx) => {
      sec.classList.toggle("is-active", idx === state.chapter);
    });
  }

  function goToChapter(index, { scroll = true } = {}) {
    const clamped = Math.max(0, Math.min(CHAPTER_META.length - 1, index));
    state.chapter = clamped;
    if (state.overview) {
      const target = document.querySelector(`.chapter[data-chapter="${clamped}"]`);
      if (target && scroll) target.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (scroll) {
      global.scrollTo({ top: 0, behavior: "smooth" });
    }
    updateChrome();
    redrawCard();
  }

  function redrawCard() {
    const canvas = document.getElementById("share-card-canvas");
    if (!canvas || !state.report) return;
    drawShareCard(canvas, state.report, state.card);
  }

  function exportJson() {
    const blob = new Blob([`${JSON.stringify(state.report, null, 2)}\n`], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wrapped-${state.report.meta.year || 2026}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Exported wrapped.json locally");
  }

  function wireStudioControls() {
    const handleInput = document.getElementById("card-handle-input");
    const privacyToggle = document.getElementById("card-privacy-toggle");
    const downloadBtn = document.getElementById("download-card-btn");
    const exportBtn = document.getElementById("download-json-btn");
    const themeBtns = document.querySelectorAll("[data-card-theme]");

    themeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.card.theme = btn.getAttribute("data-card-theme") === "light" ? "light" : "dark";
        themeBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
        redrawCard();
      });
    });

    if (handleInput) {
      handleInput.addEventListener("input", () => {
        state.card.handle = handleInput.value;
        redrawCard();
      });
    }

    if (privacyToggle) {
      privacyToggle.addEventListener("change", () => {
        state.card.hideRepos = privacyToggle.checked;
        redrawCard();
      });
    }

    if (downloadBtn) {
      downloadBtn.addEventListener("click", () => {
        const canvas = document.getElementById("share-card-canvas");
        if (!canvas) return;
        redrawCard();
        downloadCardPng(canvas, state.report.meta.year);
        showToast("Downloaded 1200×675 PNG share card");
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener("click", exportJson);
    }
  }

  function renderStage(loaderController) {
    const stage = document.getElementById("wrapped-stage");
    if (!stage) return;
    stage.innerHTML = renderAllChapters(state.report, state.card);

    stage.querySelectorAll("[data-goto]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number.parseInt(btn.getAttribute("data-goto"), 10);
        if (Number.isFinite(idx)) goToChapter(idx);
      });
    });
    stage.querySelectorAll("[data-open-loader]").forEach((btn) => {
      btn.addEventListener("click", () => loaderController.open());
    });

    wireStudioControls();
    updateChrome();
    redrawCard();
  }

  function isEditableTarget(target) {
    if (!target) return false;
    const tag = (target.tagName || "").toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target.isContentEditable);
  }

  function bindGlobalEvents(loaderController) {
    document.getElementById("topbar-progress")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-chapter-tab]");
      if (!btn) return;
      const idx = Number.parseInt(btn.getAttribute("data-chapter-tab"), 10);
      if (Number.isFinite(idx)) goToChapter(idx);
    });

    document.getElementById("prev-btn")?.addEventListener("click", () => goToChapter(state.chapter - 1));
    document.getElementById("next-btn")?.addEventListener("click", () => goToChapter(state.chapter + 1));

    document.getElementById("mode-toggle")?.addEventListener("click", () => {
      state.overview = !state.overview;
      updateChrome();
      redrawCard();
      if (state.overview) global.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("print-btn")?.addEventListener("click", () => {
      redrawCard();
      global.print();
    });

    document.addEventListener("keydown", (e) => {
      if (state.overview || isEditableTarget(e.target)) return;
      const modal = document.getElementById("loader-modal");
      if (modal && !modal.hidden) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goToChapter(state.chapter + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToChapter(state.chapter - 1);
      } else if (e.key === " ") {
        const tag = (e.target?.tagName || "").toUpperCase();
        if (tag === "BUTTON" || tag === "A") return;
        e.preventDefault();
        goToChapter(state.chapter + (e.shiftKey ? -1 : 1));
      }
    });

    // Touch swipe navigation on mobile Story Deck
    let startX = 0;
    let startY = 0;
    const stage = document.getElementById("wrapped-stage");
    stage?.addEventListener("touchstart", (e) => {
      if (state.overview || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });
    stage?.addEventListener("touchend", (e) => {
      if (state.overview || !e.changedTouches.length || isEditableTarget(e.target)) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        goToChapter(state.chapter + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });

    attachTooltips(stage);

    void loaderController;
  }

  function boot() {
    try {
      state.baseReport = readEmbeddedReport();
      state.report = state.baseReport;
      state.card.handle = state.report.meta.handle || "@builder";
    } catch (err) {
      const stage = document.getElementById("wrapped-stage");
      if (stage) stage.innerHTML = `<div class="error-banner">Failed to load report data: ${esc(err.message)}</div>`;
      return;
    }

    buildProgressTabs();
    const loaderController = bindLoaderModal({
      onLoad(nextReport, fileName) {
        state.report = nextReport;
        state.card.handle = nextReport.meta.handle || "@builder";
        state.chapter = 0;
        renderStage(loaderController);
        showToast(`Loaded ${fileName} locally (${nextReport.totals.commits} commits)`);
      },
      onReset() {
        state.report = state.baseReport;
        state.card.handle = state.baseReport.meta.handle || "@builder";
        state.chapter = 0;
        renderStage(loaderController);
        showToast("Restored embedded report");
      },
    });

    bindGlobalEvents(loaderController);
    renderStage(loaderController);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
