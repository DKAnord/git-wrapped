import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI = path.join(ROOT, "bin", "git-wrapped.mjs");

function git(cwd, args, envExtra = {}) {
  execFileSync("git", args, {
    cwd,
    env: { ...process.env, ...envExtra },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function makeCommit(cwd, filename, content, message, isoDate, authorName, authorEmail) {
  const full = path.join(cwd, filename);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
  git(cwd, ["add", filename]);
  git(cwd, ["commit", "-m", message], {
    GIT_AUTHOR_NAME: authorName,
    GIT_AUTHOR_EMAIL: authorEmail,
    GIT_AUTHOR_DATE: isoDate,
    GIT_COMMITTER_NAME: authorName,
    GIT_COMMITTER_EMAIL: authorEmail,
    GIT_COMMITTER_DATE: isoDate,
  });
}

test("CLI mines real multi-repo, multi-author, multi-month temp git repos with --anonymize-repos", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gw-cli-test-"));
  try {
    const repoA = path.join(tmp, "service-one");
    const repoB = path.join(tmp, "web-two");
    const nestedIgnored = path.join(repoA, "node_modules", "ignored-pkg");
    const outDir = path.join(tmp, "out");
    const outAnon = path.join(tmp, "out-anon");

    fs.mkdirSync(repoA, { recursive: true });
    fs.mkdirSync(repoB, { recursive: true });
    fs.mkdirSync(nestedIgnored, { recursive: true });

    git(repoA, ["init", "-b", "main"]);
    git(repoB, ["init", "-b", "main"]);
    git(nestedIgnored, ["init", "-b", "main"]);

    makeCommit(repoA, "src/app.ts", "export const a = 1;\n", "feat: bootstrap service", "2026-01-10T22:00:00Z", "Alex Rivera", "alex@example.invalid");
    makeCommit(repoA, "src/app.ts", "export const a = 2;\nexport const b = 3;\n", "fix: patch edge case", "2026-04-12T23:10:00Z", "Alex Rivera", "alex@example.invalid");
    makeCommit(repoA, "src/other.ts", "export const x = 9;\n", "feat: teammate change", "2026-05-01T10:00:00Z", "Other Dev", "other@example.invalid");
    git(repoA, ["tag", "-a", "v1.2.0", "-m", "Spring release"], {
      GIT_AUTHOR_NAME: "Alex Rivera",
      GIT_AUTHOR_EMAIL: "alex@example.invalid",
      GIT_COMMITTER_NAME: "Alex Rivera",
      GIT_COMMITTER_EMAIL: "alex@example.invalid",
      GIT_COMMITTER_DATE: "2026-04-12T23:20:00Z",
    });

    makeCommit(repoB, "ui/index.css", "body { color: white; }\n", "refactor: clean theme", "2026-09-05T21:30:00Z", "Alex Rivera", "alex@example.invalid");
    makeCommit(nestedIgnored, "index.js", "module.exports = 1;\n", "feat: should be skipped", "2026-06-01T12:00:00Z", "Alex Rivera", "alex@example.invalid");

    // Regular author-filtered run
    execFileSync(process.execPath, [
      CLI,
      "--dir", tmp,
      "--max-depth", "3",
      "--year", "2026",
      "--author", "alex@example\\.invalid",
      "--tz", "UTC",
      "--handle", "@alex-builds",
      "--out", outDir,
    ]);

    const json = JSON.parse(fs.readFileSync(path.join(outDir, "wrapped.json"), "utf8"));
    const html = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
    assert.equal(json.totals.commits, 3);
    assert.equal(json.totals.repos, 2);
    assert.equal(json.totals.releaseTags, 1);
    assert.deepEqual(json.repos.map((r) => r.name).sort(), ["service-one", "web-two"]);
    assert.equal(json.monthly[0].commits, 1);
    assert.equal(json.monthly[3].commits, 1);
    assert.equal(json.monthly[8].commits, 1);
    assert.ok(html.includes("<!doctype html>"));
    assert.ok(html.includes("share-card-canvas"));

    // Anonymized + json-only run
    execFileSync(process.execPath, [
      CLI,
      "--dir", tmp,
      "--year", "2026",
      "--all-authors",
      "--anonymize-repos",
      "--json-only",
      "--out", outAnon,
    ]);
    const anonJson = JSON.parse(fs.readFileSync(path.join(outAnon, "wrapped.json"), "utf8"));
    assert.equal(anonJson.totals.commits, 4);
    assert.equal(anonJson.meta.anonymized, true);
    assert.deepEqual(anonJson.repos.map((r) => r.name).sort(), ["Project Alpha", "Project Beta"]);
    assert.equal(fs.existsSync(path.join(outAnon, "index.html")), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("CLI --demo, --help, and --version succeed cleanly", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gw-demo-test-"));
  try {
    const version = execFileSync(process.execPath, [CLI, "--version"], { encoding: "utf8" }).trim();
    assert.equal(version, "1.0.0");

    const help = execFileSync(process.execPath, [CLI, "--help"], { encoding: "utf8" });
    assert.ok(help.includes("--anonymize-repos"));
    assert.ok(help.includes("--json-only"));

    const outDir = path.join(tmp, "demo-out");
    execFileSync(process.execPath, [CLI, "--demo", "--out", outDir]);
    assert.ok(fs.existsSync(path.join(outDir, "index.html")));
    assert.ok(fs.existsSync(path.join(outDir, "wrapped.json")));
    const demoData = JSON.parse(fs.readFileSync(path.join(outDir, "wrapped.json"), "utf8"));
    assert.equal(demoData.meta.sourceMode, "demo");
    assert.equal(demoData.meta.handle, "@alex-builds");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
