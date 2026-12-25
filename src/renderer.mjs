import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { escapeJsonForScript, sanitizeReport } from "./sanitizer.mjs";

const WEB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

const CSS_FILES = [
  "styles/tokens.css",
  "styles/layout.css",
  "styles/components.css",
  "styles/charts.css",
  "styles/modal.css",
];

const JS_FILES = [
  "js/loader.js",
  "js/paste-analyzer.js",
  "js/github-import.js",
  "js/charts.js",
  "js/card.js",
  "js/card-formats.js",
  "js/chapters.js",
  "js/interactive.js",
  "js/app.js",
];

function escapeHtmlAttr(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function readBundle(relPaths) {
  return relPaths
    .map((rel) => {
      const full = path.join(WEB_DIR, rel);
      const raw = fs.readFileSync(full, "utf8");
      return `/* ${rel} */\n${raw.trim()}`;
    })
    .join("\n\n");
}

function renderLoaderModal(year) {
  return `<div id="loader-modal" class="loader-modal no-print" hidden role="dialog" aria-modal="true" aria-labelledby="loader-title">
    <div class="loader-dialog">
      <div class="loader-header">
        <div>
          <p class="eyebrow">100% Local · Zero Upload</p>
          <h2 id="loader-title">Try Your Own Repos</h2>
        </div>
        <button type="button" class="btn-icon-only" id="loader-close" aria-label="Close importer">&times;</button>
      </div>
      <div class="modal-tabs" role="tablist" aria-label="Data import modes">
        <button type="button" class="modal-tab is-active" id="loader-tab-paste" data-loader-tab="paste" role="tab" aria-selected="true" aria-controls="loader-panel-paste">Paste Git Log</button>
        <button type="button" class="modal-tab" id="loader-tab-github" data-loader-tab="github" role="tab" aria-selected="false" aria-controls="loader-panel-github" tabindex="-1">Public GitHub</button>
        <button type="button" class="modal-tab" id="loader-tab-json" data-loader-tab="json" role="tab" aria-selected="false" aria-controls="loader-panel-json" tabindex="-1">Load JSON</button>
      </div>
      <section id="loader-panel-paste" class="modal-panel" role="tabpanel" aria-labelledby="loader-tab-paste">
        <div class="modal-row">
          <div class="filter-tabs" role="group" aria-label="Shell format">
            <button type="button" class="filter-tab is-active" data-paste-os="posix" aria-pressed="true">macOS / Linux</button>
            <button type="button" class="filter-tab" data-paste-os="powershell" aria-pressed="false">PowerShell</button>
          </div>
          <div class="filter-tabs" role="group" aria-label="Repository scope">
            <button type="button" class="filter-tab is-active" data-paste-scope="single" aria-pressed="true">Single Repo</button>
            <button type="button" class="filter-tab" data-paste-scope="multi" aria-pressed="false">Folder of Repos</button>
          </div>
          <label class="mono-hint">Year <input type="number" id="paste-year-input" class="search-input" style="width:92px;min-height:32px;flex:0 0 auto" min="1970" max="2100" value="${year}"></label>
        </div>
        <div class="cmd-box">
          <code id="paste-command-preview" class="cmd-code"></code>
          <button type="button" class="btn-pill" id="copy-paste-cmd-btn">Copy</button>
        </div>
        <textarea id="paste-input-textarea" class="paste-textarea" placeholder="Paste the output of the command above here. Parsed locally in your browser tab — nothing leaves your device."></textarea>
        <div class="modal-row" style="justify-content:space-between;margin-bottom:0">
          <label class="mono-hint" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="paste-anonymize-toggle"> Anonymize repo names</label>
          <button type="button" class="btn-nav btn-nav-primary" id="paste-analyze-btn">Analyze Locally</button>
        </div>
      </section>
      <section id="loader-panel-github" class="modal-panel" role="tabpanel" aria-labelledby="loader-tab-github" hidden>
        <p class="gh-note">Opt-in client-side lookup using the unauthenticated GitHub public API (max 12 requests, zero tokens, zero calls on page load). For private repos or deeper history, use Paste Git Log.</p>
        <div class="modal-row">
          <input type="text" id="gh-username-input" class="search-input" placeholder="GitHub username (e.g. octocat)" autocomplete="username" aria-label="GitHub username">
          <input type="number" id="gh-year-input" class="search-input" style="width:96px;flex:0 0 auto" min="1970" max="2100" value="${year}" aria-label="Target year">
        </div>
        <div class="modal-row" style="justify-content:space-between;margin-bottom:0">
          <label class="mono-hint" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="gh-anonymize-toggle"> Anonymize repo names</label>
          <button type="button" class="btn-nav btn-nav-primary" id="gh-fetch-btn">Fetch Public Repos</button>
        </div>
        <p id="gh-progress-text" class="gh-progress" role="status" aria-live="polite"></p>
        <button type="button" class="btn-text" id="gh-switch-paste-btn">Hit a rate limit or need private repos? Switch to Paste Git Log</button>
      </section>
      <section id="loader-panel-json" class="modal-panel" role="tabpanel" aria-labelledby="loader-tab-json" hidden>
        <div class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="Drop wrapped.json here or click to browse">
          <p class="dropzone-title">Drop <code>wrapped.json</code> here</p>
          <p class="dropzone-sub">Parsed strictly inside your browser tab. Nothing leaves your device.</p>
          <span class="btn-pill">Choose File</span>
          <input type="file" id="json-file-input" accept=".json,application/json" hidden>
        </div>
        <p class="mono-hint" style="margin:10px 0 0">CLI tip: <code>npx github:DKAnord/git-wrapped --json-only</code></p>
      </section>
      <p class="loader-status" id="loader-status" role="status" aria-live="polite"></p>
      <div class="loader-footer">
        <span class="mono-hint">CLI: <code>npx github:DKAnord/git-wrapped</code></span>
        <button type="button" class="btn-text" id="restore-demo-btn">Reset to Embedded Data</button>
      </div>
    </div>
  </div>`;
}

export function renderHtml(report, { isDocs = false } = {}) {
  const safeReport = sanitizeReport(report);
  const css = readBundle(CSS_FILES);
  const js = readBundle(JS_FILES).replace(/<\/script>/gi, "<\\/script>");
  const jsonPayload = escapeJsonForScript(safeReport);
  const year = safeReport.meta?.year || 2026;
  const title = escapeHtmlAttr(safeReport.meta?.title || `Git Wrapped ${year}`);
  const brandLabel = isDocs ? `git-wrapped · ${year}` : title;

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="dark light">
  <meta name="theme-color" id="theme-color-meta" content="#0c0f0e">
  <title>${title} — Offline Story Deck</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'%3E%3Crect width='24' height='24' rx='6' fill='%230c0f0e'/%3E%3Ccircle cx='12' cy='12' r='8.5' stroke='%23f1ede2' stroke-width='1.3' opacity='0.4'/%3E%3Cpath d='M7.5 16L10.8 10.2l2.9 3.6 2.3-6' stroke='%23dca95d' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='16.2' cy='7.8' r='1.9' fill='%2345bc8d'/%3E%3C/svg%3E">
  <meta name="description" content="Self-contained offline Git Wrapped ${year} story deck, 4-slide carousel studio, and README SVG generator. Zero uploads, zero external dependencies.">
  <script>try{var t=localStorage.getItem("git-wrapped-theme");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;var m=document.getElementById("theme-color-meta");if(m)m.setAttribute("content",t==="light"?"#f6f2e8":"#0c0f0e");}}catch(e){}</script>
  <style>
${css}
  </style>
</head>
<body class="mode-story">
  <a class="skip-link" href="#wrapped-stage">Skip to story deck</a>
  <div class="ambient-glow" aria-hidden="true"></div>

  <header class="topbar no-print" role="banner">
    <div class="topbar-brand">
      <svg class="brand-mark" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.25" stroke="currentColor" stroke-width="1.4" opacity="0.45"/>
        <path d="M7.5 16.5L11 10l3.2 4 2.3-6.5" stroke="#dca95d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="16.5" cy="7.5" r="2" fill="#45bc8d"/>
      </svg>
      <span class="brand-title">${brandLabel}</span>
    </div>

    <nav class="topbar-progress" id="topbar-progress" role="tablist" aria-label="Story chapters"></nav>

    <div class="topbar-actions">
      <button type="button" class="btn-icon-only" id="theme-toggle" aria-pressed="false" aria-label="Switch to Editorial Light theme" title="Switch to Editorial Light">
        <svg class="icon icon-sun" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" stroke="currentColor" stroke-width="1.7"/>
          <path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
        </svg>
        <svg class="icon icon-moon" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" hidden>
          <path d="M20.4 14.5A8.5 8.5 0 0 1 9.5 3.6a8.5 8.5 0 1 0 10.9 10.9Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
        </svg>
      </button>
      <button type="button" class="btn-topbar" id="load-json-btn" aria-label="Try your own repositories" title="Paste git log, fetch public GitHub, or load wrapped.json">
        <svg class="icon" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 16V4m0 0l-4 4m4-4l4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span class="btn-label">Try Your Repos</span>
      </button>
      <button type="button" class="btn-topbar" id="mode-toggle" aria-pressed="false" title="Toggle between Story Deck and Full Overview">
        <svg class="icon" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="4" width="18" height="4.5" rx="1.2" stroke="currentColor" stroke-width="1.6"/>
          <rect x="3" y="10.5" width="18" height="4.5" rx="1.2" stroke="currentColor" stroke-width="1.6"/>
          <rect x="3" y="17" width="12" height="3" rx="1.2" stroke="currentColor" stroke-width="1.6"/>
        </svg>
        <span class="btn-label" id="mode-toggle-label">Full Overview</span>
      </button>
      <button type="button" class="btn-icon-only" id="print-btn" aria-label="Print or save PDF" title="Print or save PDF">
        <svg class="icon" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
          <rect x="6" y="14" width="12" height="7" rx="1" stroke="currentColor" stroke-width="1.6"/>
        </svg>
      </button>
    </div>

    <div class="progress-rail" aria-hidden="true">
      <div class="progress-rail-fill" id="progress-rail-fill"></div>
    </div>
  </header>

  <main id="wrapped-stage" class="stage" tabindex="-1">
    <noscript>
      <div class="error-banner">JavaScript is required to render the interactive Git Wrapped story deck and share card studio.</div>
    </noscript>
  </main>

  <footer class="deck-controls no-print" id="deck-controls" aria-label="Chapter navigation">
    <div class="deck-meta" aria-live="polite">
      <span class="chapter-indicator tabular" id="chapter-indicator">1 / 7</span>
      <span class="chapter-name-hint" id="chapter-name-hint">Opening Cover</span>
    </div>

    <div class="deck-hint" aria-hidden="true">
      <kbd>&larr;</kbd> <kbd>&rarr;</kbd> <kbd>Space</kbd> <kbd>1-7</kbd>
    </div>

    <div class="deck-nav-btns">
      <button type="button" class="btn-nav" id="prev-btn" aria-label="Previous chapter">
        <svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>Prev</span>
      </button>
      <button type="button" class="btn-nav btn-nav-primary" id="next-btn" aria-label="Next chapter">
        <span>Next</span>
        <svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
    </div>
  </footer>

  <div id="repo-drawer" class="drawer-backdrop no-print" hidden role="dialog" aria-modal="true" aria-labelledby="repo-drawer-title"><div class="drawer-panel" id="repo-drawer-panel"></div></div>

  ${renderLoaderModal(year)}

  <div id="floating-tooltip" class="tooltip" role="tooltip" hidden></div>
  <div id="toast" class="toast no-print" role="status" aria-live="polite" hidden></div>

  <script type="application/json" id="wrapped-data">${jsonPayload}</script>
  <script>
${js}
  </script>
</body>
</html>
`;
}

export function writeReport({ report, outDir, jsonOnly = false, isDocs = false }) {
  const safeReport = sanitizeReport(report);
  fs.mkdirSync(outDir, { recursive: true });

  const jsonPath = path.join(outDir, "wrapped.json");
  fs.writeFileSync(jsonPath, `${JSON.stringify(safeReport, null, 2)}\n`, "utf8");

  let htmlPath = null;
  if (!jsonOnly) {
    htmlPath = path.join(outDir, "index.html");
    fs.writeFileSync(htmlPath, renderHtml(safeReport, { isDocs }), "utf8");
  }
  return { jsonPath, htmlPath };
}

export function writeDocs(report, outDir) {
  const safeReport = sanitizeReport(report);
  fs.mkdirSync(outDir, { recursive: true });
  const htmlPath = path.join(outDir, "index.html");
  fs.writeFileSync(htmlPath, renderHtml(safeReport, { isDocs: true }), "utf8");
  return htmlPath;
}
