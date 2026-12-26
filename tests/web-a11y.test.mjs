import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function createFakeDom() {
  const docListeners = new Map();

  class FakeClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    toggle(name, force) {
      const on = force === undefined ? !this.set.has(name) : Boolean(force);
      if (on) this.set.add(name); else this.set.delete(name);
      return on;
    }
    contains(name) { return this.set.has(name); }
  }

  class FakeElement {
    constructor(tagName = "div", id = "") {
      this.tagName = tagName.toUpperCase();
      this.id = id;
      this.hidden = false;
      this.isConnected = true;
      this.offsetParent = {};
      this.tabIndex = 0;
      this.attributes = new Map();
      this.listeners = new Map();
      this.classList = new FakeClassList(this);
      this.style = {};
      this.children = [];
      this.parentElement = null;
      this._innerHTML = "";
      this.textContent = "";
      this.width = 0;
      this.height = 0;
    }
    set innerHTML(val) { this._innerHTML = String(val); }
    get innerHTML() { return this._innerHTML; }
    setAttribute(k, v) {
      this.attributes.set(k, String(v));
      if (k === "id") this.id = String(v);
      if (k === "tabindex") this.tabIndex = Number(v);
    }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    toggleAttribute(k, force) {
      const on = force === undefined ? !this.attributes.has(k) : Boolean(force);
      if (on) this.attributes.set(k, ""); else this.attributes.delete(k);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatchEvent(evt) {
      evt.target = evt.target || this;
      evt.preventDefault = evt.preventDefault || (() => { evt.defaultPrevented = true; });
      evt.stopPropagation = evt.stopPropagation || (() => { evt.propagationStopped = true; });
      for (const fn of this.listeners.get(evt.type) || []) fn(evt);
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (sel.startsWith("[") && sel.endsWith("]")) {
          const attr = sel.slice(1, -1);
          if (cur.attributes?.has(attr)) return cur;
        }
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll() { return []; }
    querySelector() { return null; }
    focus() { documentMock.activeElement = this; }
    appendChild(child) { child.parentElement = this; this.children.push(child); return child; }
    remove() {}
    getContext() { return null; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 120, height: 40 }; }
  }

  const byId = new Map();
  const makeEl = (tag, id) => {
    const el = new FakeElement(tag, id);
    if (id) byId.set(id, el);
    return el;
  };

  const drawer = makeEl("div", "repo-drawer");
  drawer.hidden = true;
  const drawerPanel = makeEl("div", "repo-drawer-panel");
  drawer.appendChild(drawerPanel);
  const tooltip = makeEl("div", "floating-tooltip");
  tooltip.hidden = true;
  const topbarProgress = makeEl("nav", "topbar-progress");
  const studioTabs = makeEl("div", "studio-format-tabs");
  const stage = makeEl("main", "wrapped-stage");

  const documentMock = {
    readyState: "loading",
    activeElement: null,
    documentElement: { dataset: {} },
    body: makeEl("body"),
    createElement: (tag) => new FakeElement(tag),
    getElementById: (id) => byId.get(id) || null,
    querySelector: (sel) => (sel === ".studio-format-tabs" ? studioTabs : null),
    querySelectorAll: () => [],
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = docListeners.get(type) || [];
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchDocKey(evt) {
      evt.target = evt.target || documentMock.activeElement || documentMock.body;
      evt.preventDefault = evt.preventDefault || (() => { evt.defaultPrevented = true; });
      evt.stopPropagation = evt.stopPropagation || (() => { evt.propagationStopped = true; });
      for (const fn of [...(docListeners.get("keydown") || [])]) fn(evt);
    },
    triggerReady() {
      for (const fn of [...(docListeners.get("DOMContentLoaded") || [])]) fn();
    },
  };

  return { documentMock, drawer, drawerPanel, tooltip, topbarProgress, studioTabs, stage, FakeElement };
}

function loadAppModules(dom) {
  const ctx = {
    console, Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Map, Set, Error, Intl,
    setTimeout, clearTimeout,
    document: dom.documentMock,
    localStorage: { getItem: () => null, setItem() {} },
    navigator: {},
    innerWidth: 1280,
    innerHeight: 800,
    scrollTo() {},
    Blob: class FakeBlob { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL: () => "blob:mock", revokeObjectURL() {} },
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of [
    "web/js/loader.js",
    "web/js/charts.js",
    "web/js/card.js",
    "web/js/card-formats.js",
    "web/js/chapters.js",
    "web/js/interactive.js",
    "web/js/app.js",
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), ctx, { filename: rel });
  }
  return ctx.GW;
}

test("#repo-drawer traps Tab/Shift+Tab, hides tooltip on Escape, and restores connected opener focus", () => {
  const dom = createFakeDom();
  const GW = loadAppModules(dom);
  const opener = new dom.FakeElement("button", "repo-card-1");
  const stray = new dom.FakeElement("button", "outside-btn");
  const btnA = new dom.FakeElement("button", "repo-drawer-close");
  const btnB = new dom.FakeElement("button", "repo-drawer-extra");
  let drawerButtons = [btnA];

  dom.documentMock.getElementById = (id) => {
    if (id === "repo-drawer") return dom.drawer;
    if (id === "repo-drawer-panel") return dom.drawerPanel;
    if (id === "repo-drawer-close") return btnA;
    if (id === "floating-tooltip") return dom.tooltip;
    return null;
  };
  dom.drawer.querySelectorAll = () => drawerButtons;

  // 1. Single-button drawer keeps focus on btnA on Tab & Shift+Tab
  opener.focus();
  GW.interactive.openRepoDrawer({ name: "alpha", commits: 5, sharePct: 100, activeDays: 2, releaseTags: 0, additions: 10, deletions: 2, topLanguage: "TypeScript", monthly: Array(12).fill(0) }, {});
  assert.equal(dom.drawer.hidden, false);
  assert.equal(dom.documentMock.activeElement, btnA);

  const eTabSingle = { key: "Tab", shiftKey: false };
  dom.documentMock.dispatchDocKey(eTabSingle);
  assert.equal(eTabSingle.defaultPrevented, true);
  assert.equal(dom.documentMock.activeElement, btnA);

  // 2. Multi-button drawer wraps Tab & Shift+Tab and pulls stray focus back inside
  drawerButtons = [btnA, btnB];
  btnB.focus();
  const eTabLast = { key: "Tab", shiftKey: false };
  dom.documentMock.dispatchDocKey(eTabLast);
  assert.equal(eTabLast.defaultPrevented, true);
  assert.equal(dom.documentMock.activeElement, btnA);

  const eShiftFirst = { key: "Tab", shiftKey: true };
  dom.documentMock.dispatchDocKey(eShiftFirst);
  assert.equal(eShiftFirst.defaultPrevented, true);
  assert.equal(dom.documentMock.activeElement, btnB);

  stray.focus();
  const eStray = { key: "Tab", shiftKey: false };
  dom.documentMock.dispatchDocKey(eStray);
  assert.equal(eStray.defaultPrevented, true);
  assert.equal(dom.documentMock.activeElement, btnA);

  // 3. Escape closes drawer, hides floating tooltip, and restores connected opener focus
  dom.tooltip.hidden = false;
  const eEsc = { key: "Escape" };
  dom.documentMock.dispatchDocKey(eEsc);
  assert.equal(dom.drawer.hidden, true);
  assert.equal(dom.tooltip.hidden, true);
  assert.equal(dom.documentMock.activeElement, opener);

  // 4. Disconnected opener does not receive focus on close
  opener.isConnected = false;
  opener.focus();
  GW.interactive.openRepoDrawer({ name: "beta", commits: 1, sharePct: 100, activeDays: 1, releaseTags: 0, additions: 1, deletions: 0, topLanguage: "Go", monthly: Array(12).fill(0) }, {});
  stray.focus();
  dom.documentMock.dispatchDocKey({ key: "Escape" });
  assert.equal(dom.documentMock.activeElement, stray);
});

test("roving tablist keys work on #topbar-progress and .studio-format-tabs without bleeding chapter state", () => {
  const dom = createFakeDom();
  const GW = loadAppModules(dom);
  const st = GW.app.getState();
  st.report = { meta: { year: 2026, handle: "@alex" }, totals: { commits: 10, activeDays: 3, repos: 1 }, monthly: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, label: "M", commits: 0 })), archetype: { tagline: "Ship" }, repos: [], languages: [] };

  const chTabs = Array.from({ length: 7 }, (_, i) => {
    const b = new dom.FakeElement("button");
    b.setAttribute("data-chapter-tab", String(i));
    b.tabIndex = i === 0 ? 0 : -1;
    b.parentElement = dom.topbarProgress;
    return b;
  });
  const fmtTabs = ["card", "carousel", "svg"].map((fmt, i) => {
    const b = new dom.FakeElement("button");
    b.setAttribute("data-studio-format", fmt);
    b.tabIndex = i === 0 ? 0 : -1;
    b.parentElement = dom.studioTabs;
    return b;
  });

  dom.topbarProgress.querySelectorAll = () => chTabs;
  dom.studioTabs.querySelectorAll = () => fmtTabs;
  dom.documentMock.querySelectorAll = (sel) => (sel === ".step-dot" ? chTabs : sel === "[data-studio-format]" ? fmtTabs : []);

  // Invoke DOMContentLoaded boot with minimal embedded data or wire handlers via stage
  const dataEl = new dom.FakeElement("script", "wrapped-data");
  dataEl.textContent = JSON.stringify({
    meta: { year: 2026, handle: "@alex", title: "Wrapped" },
    totals: { commits: 10, activeDays: 3, repos: 1 },
    monthly: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, label: "Jan", commits: 1 })),
    heatmap: Array.from({ length: 7 }, () => Array(24).fill(0)),
    calendar: {}, streaks: { longest: 1, current: 1, activeDays: 3, longestGapDays: 0 },
    languages: [], workTypes: [], repos: [], biggestDays: [], milestones: [],
    archetype: { id: "steady-craftsperson", name: "Steady Craftsperson", tagline: "Ship", scores: [] },
  });
  const origGetById = dom.documentMock.getElementById;
  dom.documentMock.getElementById = (id) => (id === "wrapped-data" ? dataEl : origGetById(id));

  dom.documentMock.triggerReady();

  // Navigate topbar-progress via ArrowRight -> End -> Home
  chTabs[0].focus();
  dom.topbarProgress.dispatchEvent({ type: "keydown", key: "ArrowRight", target: chTabs[0] });
  assert.equal(GW.app.getState().chapter, 1);
  assert.equal(chTabs[1].tabIndex, 0);
  assert.equal(chTabs[0].tabIndex, -1);
  assert.equal(dom.documentMock.activeElement, chTabs[1]);

  dom.topbarProgress.dispatchEvent({ type: "keydown", key: "End", target: chTabs[1] });
  assert.equal(GW.app.getState().chapter, 6);
  assert.equal(chTabs[6].tabIndex, 0);

  // Navigate studio-format-tabs via ArrowLeft (wraps card -> svg) without changing chapter 6
  fmtTabs[0].focus();
  const fmtEvt = { type: "keydown", key: "ArrowLeft", target: fmtTabs[0] };
  dom.studioTabs.dispatchEvent(fmtEvt);
  assert.equal(fmtEvt.propagationStopped, true);
  assert.equal(GW.app.getState().card.format, "svg");
  assert.equal(GW.app.getState().chapter, 6);
  assert.equal(fmtTabs[2].tabIndex, 0);
  assert.equal(fmtTabs[0].tabIndex, -1);
  assert.equal(dom.documentMock.activeElement, fmtTabs[2]);
});

test("#repo-drawer tooltip delegation updates #floating-tooltip on pointermove", () => {
  const dom = createFakeDom();
  const GW = loadAppModules(dom);
  GW.charts.attachTooltips(dom.drawer);

  const bar = new dom.FakeElement("div");
  bar.setAttribute("data-tip-title", "Features");
  bar.setAttribute("data-tip-body", "12 commits (60.0%)");
  bar.parentElement = dom.drawer;

  dom.drawer.dispatchEvent({ type: "pointermove", target: bar, clientX: 200, clientY: 300 });
  assert.equal(dom.tooltip.hidden, false);
  assert.ok(dom.tooltip.innerHTML.includes("Features"));
  assert.ok(dom.tooltip.innerHTML.includes("12 commits (60.0%)"));
});

test("buildExportReport with hideRepos redacts repos[].tags and meta.authorScope without mutating source", () => {
  const dom = createFakeDom();
  const GW = loadAppModules(dom);
  const src = {
    meta: { year: 2026, title: "Wrapped secret-core", authorScope: "secret-core local scan", warnings: [] },
    repos: [
      {
        name: "secret-core",
        commits: 20,
        tags: [{ name: "v1.0.0 (secret-core)", date: "2026-04-01", detail: "Release secret-core to prod" }],
      },
    ],
    monthly: [], calendarDetails: {}, biggestDays: [], contributors: [], milestones: [],
  };

  const exported = GW.cardFormats.buildExportReport(src, { hideRepos: true });
  const text = JSON.stringify(exported);
  assert.equal(text.includes("secret-core"), false);
  assert.equal(exported.repos[0].name, "Project Alpha");
  assert.equal(exported.repos[0].tags[0].name, "v1.0.0 (Project Alpha)");
  assert.equal(exported.repos[0].tags[0].detail, "Release Project Alpha to prod");
  assert.equal(exported.meta.authorScope, "Project Alpha local scan");
  // Source object untouched
  assert.equal(src.repos[0].tags[0].name, "v1.0.0 (secret-core)");
  assert.equal(src.meta.authorScope, "secret-core local scan");
});
