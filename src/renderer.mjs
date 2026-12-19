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
];

const JS_FILES = [
  "js/loader.js",
  "js/charts.js",
  "js/card.js",
  "js/chapters.js",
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

export function renderHtml(report, { isDocs = false } = {}) {
  const safeReport = sanitizeReport(report);
  const css = readBundle(CSS_FILES);
  const js = readBundle(JS_FILES).replace(/<\/script>/gi, "<\\/script>");
  const jsonPayload = escapeJsonForScript(safeReport);
  const year = safeReport.meta?.year || 2026;
  const title = escapeHtmlAttr(safeReport.meta?.title || `Git Wrapped ${year}`);
  const brandLabel = isDocs ? `git-wrapped · ${year}` : title;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>${title} — Offline Story Deck</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'%3E%3Crect width='24' height='24' rx='6' fill='%230c0f0e'/%3E%3Ccircle cx='12' cy='12' r='8.5' stroke='%23f1ede2' stroke-width='1.3' opacity='0.4'/%3E%3Cpath d='M7.5 16L10.8 10.2l2.9 3.6 2.3-6' stroke='%23dca95d' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='16.2' cy='7.8' r='1.9' fill='%2345bc8d'/%3E%3C/svg%3E">
  <meta name="description" content="Self-contained offline Git Wrapped ${year} story deck and 1200x675 share card studio. Zero uploads, zero external dependencies.">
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
      <button type="button" class="btn-topbar" id="load-json-btn" aria-label="Load wrapped.json file" title="Drop or select your own wrapped.json locally">
        <svg class="icon" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 16V4m0 0l-4 4m4-4l4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span class="btn-label">Load JSON</span>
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
      <kbd>&larr;</kbd> <kbd>&rarr;</kbd> <kbd>Space</kbd>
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

  <div id="loader-modal" class="loader-modal no-print" hidden role="dialog" aria-modal="true" aria-labelledby="loader-title">
    <div class="loader-dialog">
      <div class="loader-header">
        <div>
          <p class="eyebrow">100% Local · Zero Upload</p>
          <h2 id="loader-title">Load Your wrapped.json</h2>
        </div>
        <button type="button" class="btn-icon-only" id="loader-close" aria-label="Close loader">&times;</button>
      </div>
      <div class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="Drop wrapped.json here or click to browse">
        <p class="dropzone-title">Drop <code>wrapped.json</code> here</p>
        <p class="dropzone-sub">Parsed strictly inside your browser tab. Nothing leaves your device.</p>
        <span class="btn-pill">Choose File</span>
        <input type="file" id="json-file-input" accept=".json,application/json" hidden>
      </div>
      <p class="loader-status" id="loader-status" role="status" aria-live="polite"></p>
      <div class="loader-footer">
        <span class="mono-hint">Tip: generate one with <code>npx git-wrapped --json-only</code></span>
        <button type="button" class="btn-text" id="restore-demo-btn">Reset to Embedded Data</button>
      </div>
    </div>
  </div>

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
