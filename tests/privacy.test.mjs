import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeCommits } from "../src/analyzer.mjs";
import { buildDemoReport } from "../src/demo-data.mjs";
import { renderHtml } from "../src/renderer.mjs";
import { sanitizeReport, sanitizeString } from "../src/sanitizer.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Construct synthetic forbidden tokens dynamically so self-scans stay clean.
const TOK_CLASSIC = `${["gh", "p_"].join("")}AbCdEfGhIjKlMnOpQrStUv123456`;
const TOK_FINE = `${["github_", "pat_"].join("")}11ABCDEFG_0123456789abcdef`;
const TOK_SK = `${["sk", "-"].join("")}proj_1234567890abcdef1234`;
const TOK_ANTH = `${["sk-", "ant-"].join("")}api03_1234567890abcdef`;
const TOK_NPM = `${["np", "m_"].join("")}1234567890abcdef123456`;
const TOK_PK_LIVE = `${["pk_", "live_"].join("")}51AbCdEfGhIjKlMnOpQr`;
const TOK_SK_LIVE = `${["sk_", "live_"].join("")}51AbCdEfGhIjKlMnOpQr`;
const TOK_GLPAT = `${["gl", "pat-"].join("")}1234567890abcdef1234`;
const TOK_JWT = `${["ey", "J"].join("")}hbGciOiJIUzI1NiJ9.${["ey", "J"].join("")}zdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c`;
const TOK_CLOUD = `${["AI", "za"].join("")}SyExampleKeyValue987654321`;
const TOK_AUTH_HDR = `${["Be", "arer"].join("")} ${["ey", "J"].join("")}hbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9`;
const TOK_BASIC_URL = `${["ht", "tps://"].join("")}alice:s3cr3tpass@example.invalid/org/repo.git`;
const LAN_IP = ["192", "168", "1", "42"].join(".");
const TAIL_IP = ["100", "76", "22", "9"].join(".");
const POSIX_HOME = `/${["ho", "me"].join("")}/alice/project/secret.env`;
const POSIX_CFG = `/${["con", "fig"].join("")}/workspace/app/.env`;
const POSIX_USERS = `/${["Us", "ers"].join("")}/alice/code/repo`;
const WIN_PATH = `${"C"}:\\${["Us", "ers"].join("")}\\alice\\code\\repo`;

test("sanitizeString scrubs emails, paths, IPs, JWTs, basic-auth URLs, and secret tokens", () => {
  const dirty = [
    "fix: contact alice.smith@example.org",
    `tokens ${TOK_CLASSIC} ${TOK_FINE} ${TOK_SK} ${TOK_ANTH} ${TOK_NPM} ${TOK_PK_LIVE} ${TOK_SK_LIVE} ${TOK_GLPAT} ${TOK_CLOUD}`,
    `jwt ${TOK_JWT}`,
    `auth ${TOK_AUTH_HDR}`,
    `url ${TOK_BASIC_URL}`,
    `host ${LAN_IP} or ${TAIL_IP}`,
    `paths ${POSIX_HOME} ${POSIX_CFG} ${POSIX_USERS} ${WIN_PATH}`,
  ].join(" | ");

  const clean = sanitizeString(dirty);

  for (const needle of [
    "alice.smith@example.org",
    TOK_CLASSIC,
    TOK_FINE,
    TOK_SK,
    TOK_ANTH,
    TOK_NPM,
    TOK_PK_LIVE,
    TOK_SK_LIVE,
    TOK_GLPAT,
    TOK_JWT,
    TOK_CLOUD,
    TOK_AUTH_HDR,
    "alice:s3cr3tpass@",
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
  assert.ok(clean.includes("https://[redacted-auth]@example.invalid/org/repo.git"));
  assert.ok(clean.includes("[redacted-ip]"));
  assert.ok(clean.includes("[redacted-path]"));

  const sshGitAndQuery = sanitizeString(
    [
      `${["ss", "h://"].join("")}deploy:k3yPass@git.example.invalid/org/repo.git`,
      `${["gi", "t://"].join("")}ci:t0k3n99@git.example.invalid/org/repo.git`,
      "https://docs.example.invalid?next=foo:bar@baz",
      "https://docs.example.invalid#sec:1@top",
    ].join(" ")
  );
  assert.equal(sshGitAndQuery.includes("deploy:k3yPass@"), false);
  assert.equal(sshGitAndQuery.includes("ci:t0k3n99@"), false);
  assert.ok(sshGitAndQuery.includes("ssh://[redacted-auth]@git.example.invalid/org/repo.git"));
  assert.ok(sshGitAndQuery.includes("git://[redacted-auth]@git.example.invalid/org/repo.git"));
  assert.ok(sshGitAndQuery.includes("https://docs.example.invalid?next=foo:"));
  assert.ok(sshGitAndQuery.includes("https://docs.example.invalid#sec:1@top"));
});

test("analyzeCommits never exposes author emails inside contributors or warnings", () => {
  const report = analyzeCommits({
    commits: [
      { repo: "r1", fullHash: "a".repeat(40), hash: "a".repeat(12), authorName: "Alice", authorEmail: "alice@example.org", isoDate: "2026-02-01T10:00:00Z", subject: "feat: init", additions: 5, deletions: 0, filesChanged: 1, extStats: {} },
      { repo: "r1", fullHash: "b".repeat(40), hash: "b".repeat(12), authorName: "Bob", authorEmail: "bob@example.org", isoDate: "2026-02-02T10:00:00Z", subject: "fix: typo", additions: 1, deletions: 1, filesChanged: 1, extStats: {} },
    ],
    warnings: [`Failed for alice@example.org at ${POSIX_HOME}`],
    year: 2026,
  });
  const text = JSON.stringify(report);
  assert.equal(text.includes("alice@example.org"), false);
  assert.equal(text.includes("bob@example.org"), false);
  assert.equal(text.includes(POSIX_HOME), false);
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
    ["np", "m_"].join(""),
    ["sk-", "ant-"].join(""),
    ["pk_", "live_"].join(""),
    ["sk_", "live_"].join(""),
    ["gl", "pat-"].join(""),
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

  const macUsersPat = `/${["Us", "ers"].join("")}/`;
  for (const pat of forbidden) {
    assert.equal(serialized.includes(pat), false, `JSON leaked pattern: ${pat}`);
    if (pat === macUsersPat) {
      // Allow lowercase REST literal `${API_BASE}/users/` in github-import.js while still blocking macOS home paths.
      assert.equal(html.includes(pat), false, `HTML leaked pattern: ${pat}`);
    } else {
      assert.equal(html.toLowerCase().includes(pat.toLowerCase()), false, `HTML leaked pattern: ${pat}`);
    }
  }
  assert.equal(/<script[^>]+src=["']http/i.test(html), false);
  assert.equal(/<link[^>]+href=["']http/i.test(html), false);
  assert.equal(html.includes('<meta name="theme-color" id="theme-color-meta" content="#0c0f0e">'), true);
  assert.equal(html.includes("viewport-fit=cover"), true);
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
