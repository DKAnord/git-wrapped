import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDemoReport } from "../src/demo-data.mjs";
import { renderHtml } from "../src/renderer.mjs";
import { sanitizeReport, sanitizeString } from "../src/sanitizer.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Construct synthetic forbidden tokens dynamically so self-scans stay clean.
const TOK_CLASSIC = `${["gh", "p_"].join("")}AbCdEfGhIjKlMnOpQrStUv123456`;
const TOK_FINE = `${["github_", "pat_"].join("")}11ABCDEFG_0123456789abcdef`;
const TOK_SK = `${["sk", "-"].join("")}proj_1234567890abcdef1234`;
const TOK_CLOUD = `${["AI", "za"].join("")}SyExampleKeyValue987654321`;
const TOK_AUTH_HDR = `${["Be", "arer"].join("")} eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9`;
const LAN_IP = ["192", "168", "1", "42"].join(".");
const TAIL_IP = ["100", "76", "22", "9"].join(".");
const POSIX_HOME = `/${["ho", "me"].join("")}/alice/project/secret.env`;
const POSIX_CFG = `/${["con", "fig"].join("")}/workspace/app/.env`;
const POSIX_USERS = `/${["Us", "ers"].join("")}/alice/code/repo`;
const WIN_PATH = `${"C"}:\\${["Us", "ers"].join("")}\\alice\\code\\repo`;

test("sanitizeString scrubs emails, absolute paths, LAN/Tailscale IPs, and secret patterns", () => {
  const dirty = [
    "fix: contact alice.smith@example.org",
    `token ${TOK_CLASSIC} and ${TOK_FINE}`,
    `keys ${TOK_SK} and ${TOK_CLOUD}`,
    `auth ${TOK_AUTH_HDR}`,
    `host ${LAN_IP} or ${TAIL_IP}`,
    `paths ${POSIX_HOME} ${POSIX_CFG} ${POSIX_USERS} ${WIN_PATH}`,
  ].join(" | ");

  const clean = sanitizeString(dirty);

  for (const needle of [
    "alice.smith@example.org",
    TOK_CLASSIC,
    TOK_FINE,
    TOK_SK,
    TOK_CLOUD,
    TOK_AUTH_HDR,
    LAN_IP,
    TAIL_IP,
    POSIX_HOME,
    POSIX_CFG,
    POSIX_USERS,
    WIN_PATH,
  ]) {
    assert.equal(clean.includes(needle), false, `Expected "${needle}" to be scrubbed from: ${clean}`);
  }
  assert.ok(clean.includes("[redacted-email]"));
  assert.ok(clean.includes("[redacted-secret]"));
  assert.ok(clean.includes("[redacted-auth]"));
  assert.ok(clean.includes("[redacted-ip]"));
  assert.ok(clean.includes("[redacted-path]"));
});

test("generated demo JSON/HTML contain zero external CDNs and zero leaked patterns", () => {
  const report = buildDemoReport({ year: 2026 });
  const serialized = JSON.stringify(sanitizeReport(report));
  const html = renderHtml(report, { isDocs: true });

  const forbidden = [
    ["192", "168", ""].join("."),
    ["100", "76", ""].join("."),
    ["gh", "p_"].join(""),
    ["github_", "pat_"].join(""),
    ["AI", "za"].join(""),
    ["Be", "arer "].join(""),
    `/${["ho", "me"].join("")}/`,
    `/${["con", "fig"].join("")}/`,
    `/${["Us", "ers"].join("")}/`,
    ["https://", "fonts."].join(""),
    ["unpkg", ".com"].join(""),
    ["jsde", "livr"].join(""),
    ["cdn", "js"].join(""),
  ];

  for (const pat of forbidden) {
    assert.equal(serialized.includes(pat), false, `JSON leaked pattern: ${pat}`);
    assert.equal(html.toLowerCase().includes(pat.toLowerCase()), false, `HTML leaked pattern: ${pat}`);
  }
  assert.equal(/<script[^>]+src=["']http/i.test(html), false);
  assert.equal(/<link[^>]+href=["']http/i.test(html), false);
});

test("authored source files stay strictly under 400 lines", () => {
  const sourceExts = new Set([".js", ".mjs", ".css", ".py", ".sql"]);
  const skipDirs = new Set([".git", "node_modules", "coverage", "git-wrapped-report"]);

  function walk(dir, acc = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skipDirs.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, acc);
      else if (entry.isFile() && sourceExts.has(path.extname(entry.name))) acc.push(full);
    }
    return acc;
  }

  for (const file of walk(ROOT)) {
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split("\n").length - (content.endsWith("\n") ? 1 : 0);
    const rel = path.relative(ROOT, file);
    assert.ok(lines < 400, `${rel} has ${lines} lines (limit < 400)`);
  }
});
