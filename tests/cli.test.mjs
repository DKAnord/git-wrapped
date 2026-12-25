import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractExtension } from "../src/git-miner.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI = path.join(ROOT, "bin", "git-wrapped.mjs");
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;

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

test("CLI mines multi-repo history with --branches, --exclude, --no-compare, and tag suppression", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gw-cli-test-"));
  try {
    const repoA = path.join(tmp, "service-one");
    const repoB = path.join(tmp, "web-two");
    const repoOther = path.join(tmp, "other-only");
    const repoExcluded = path.join(tmp, "client-sandbox");
    const nestedIgnored = path.join(repoA, "node_modules", "ignored-pkg");
    const outDir = path.join(tmp, "out");
    const outBranches = path.join(tmp, "out-branches");
    const outAnon = path.join(tmp, "out-anon");

    for (const dir of [repoA, repoB, repoOther, repoExcluded, nestedIgnored]) {
      fs.mkdirSync(dir, { recursive: true });
      git(dir, ["init", "-b", "main"]);
    }

    // Previous year commit for YoY verification
    makeCommit(repoA, "src/legacy.ts", "export const old = 0;\n", "chore: seed 2025", "2025-11-10T18:00:00Z", "Alex Rivera", "alex@example.invalid");
    makeCommit(repoA, "src/app.ts", "export const a = 1;\n", "feat(core): bootstrap service", "2026-01-10T22:00:00Z", "Alex Rivera", "alex@example.invalid");
    makeCommit(repoA, "src/app.ts", "export const a = 2;\nexport const b = 3;\n", "fix(core): patch edge case", "2026-04-12T23:10:00Z", "Alex Rivera", "alex@example.invalid");
    makeCommit(repoA, "src/other.ts", "export const x = 9;\n", "feat: teammate change", "2026-05-01T10:00:00Z", "Other Dev", "other@example.invalid");
    git(repoA, ["tag", "-a", "v1.2.0", "-m", "Spring release"], {
      GIT_AUTHOR_NAME: "Alex Rivera",
      GIT_AUTHOR_EMAIL: "alex@example.invalid",
      GIT_COMMITTER_NAME: "Alex Rivera",
      GIT_COMMITTER_EMAIL: "alex@example.invalid",
      GIT_COMMITTER_DATE: "2026-04-12T23:20:00Z",
    });

    // Unmerged feature branch commit (seen only with --branches)
    git(repoA, ["checkout", "-b", "feature/wip"]);
    makeCommit(repoA, "src/wip.ts", "export const wip = true;\n", "feat(wip): branch prototype", "2026-07-07T21:00:00Z", "Alex Rivera", "alex@example.invalid");
    git(repoA, ["checkout", "main"]);

    makeCommit(repoB, "ui/index.css", "body { color: white; }\n", "refactor(ui): clean theme", "2026-09-05T21:30:00Z", "Alex Rivera", "alex@example.invalid");
    makeCommit(nestedIgnored, "index.js", "module.exports = 1;\n", "feat: should be skipped", "2026-06-01T12:00:00Z", "Alex Rivera", "alex@example.invalid");

    // Repo with zero commits from Alex — its tag must NOT leak into Alex's report
    makeCommit(repoOther, "main.py", "print(1)\n", "feat: other author only", "2026-08-01T12:00:00Z", "Other Dev", "other@example.invalid");
    git(repoOther, ["tag", "-a", "v9.0.0", "-m", "Other author release"], {
      GIT_AUTHOR_NAME: "Other Dev",
      GIT_AUTHOR_EMAIL: "other@example.invalid",
      GIT_COMMITTER_NAME: "Other Dev",
      GIT_COMMITTER_EMAIL: "other@example.invalid",
      GIT_COMMITTER_DATE: "2026-08-02T12:00:00Z",
    });

    // Repo matched by --exclude glob
    makeCommit(repoExcluded, "exp.ts", "export const e = 1;\n", "feat: excluded sandbox", "2026-03-01T12:00:00Z", "Alex Rivera", "alex@example.invalid");

    // Regular author-filtered run with --exclude and YoY enabled
    execFileSync(process.execPath, [
      CLI, "--dir", tmp, "--max-depth", "3", "--exclude", "*-sandbox",
      "--year", "2026", "--author", "alex@example\\.invalid", "--tz", "UTC",
      "--handle", "@alex-builds", "--out", outDir,
    ]);

    const json = JSON.parse(fs.readFileSync(path.join(outDir, "wrapped.json"), "utf8"));
    const html = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
    assert.equal(json.meta.schemaVersion, "2.0.0");
    assert.equal(json.totals.commits, 3);
    assert.equal(json.totals.repos, 2);
    assert.equal(json.totals.releaseTags, 1);
    assert.deepEqual(json.repos.map((r) => r.name).sort(), ["service-one", "web-two"]);
    assert.equal(json.yoy?.prevCommits, 1);
    assert.equal(json.milestones.some((m) => m.title === "v9.0.0"), false);
    assert.ok(html.includes("<!doctype html>"));
    assert.ok(html.includes("share-card-canvas"));

    // --branches + --no-compare + --exclude substring
    execFileSync(process.execPath, [
      CLI, "--dir", tmp, "--exclude", "sandbox", "--branches", "--no-compare",
      "--year", "2026", "--author", "alex@example\\.invalid", "--json-only", "--out", outBranches,
    ]);
    const branchJson = JSON.parse(fs.readFileSync(path.join(outBranches, "wrapped.json"), "utf8"));
    assert.equal(branchJson.totals.commits, 4);
    assert.equal(branchJson.meta.compareYear, null);
    assert.equal(branchJson.yoy, null);

    // Anonymized + --all-authors + --exclude
    execFileSync(process.execPath, [
      CLI, "--dir", tmp, "--exclude", "other-*", "--exclude", "client-*",
      "--year", "2026", "--all-authors", "--anonymize-repos", "--json-only", "--out", outAnon,
    ]);
    const anonJson = JSON.parse(fs.readFileSync(path.join(outAnon, "wrapped.json"), "utf8"));
    assert.equal(anonJson.totals.commits, 4);
    assert.equal(anonJson.meta.anonymized, true);
    assert.equal(anonJson.contributors.length, 2);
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
    assert.equal(version, PKG_VERSION);

    const help = execFileSync(process.execPath, [CLI, "--help"], { encoding: "utf8" });
    assert.ok(help.includes("npx github:DKAnord/git-wrapped"));
    assert.ok(help.includes("--branches"));
    assert.ok(help.includes("--exclude"));
    assert.ok(help.includes("--no-compare"));
    assert.ok(help.includes("--open"));

    const outDir = path.join(tmp, "demo-out");
    const stdout = execFileSync(process.execPath, [CLI, "--demo", "--out", outDir], { encoding: "utf8" });
    assert.ok(stdout.includes("YoY"));
    assert.ok(fs.existsSync(path.join(outDir, "index.html")));
    assert.ok(fs.existsSync(path.join(outDir, "wrapped.json")));
    const demoData = JSON.parse(fs.readFileSync(path.join(outDir, "wrapped.json"), "utf8"));
    assert.equal(demoData.meta.schemaVersion, "2.0.0");
    assert.equal(demoData.meta.sourceMode, "demo");
    assert.equal(demoData.meta.handle, "@alex-builds");
    assert.ok(demoData.yoy && demoData.yoy.prevYear === 2025);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("git-miner handles quoted non-ASCII paths, core.quotePath=false, Dockerfile.*, and GNUmakefile", () => {
  assert.equal(extractExtension('"src/caf\\303\\251/app.ts"'), ".ts");
  assert.equal(extractExtension('"old/Dockerfile" => "deploy/Dockerfile.prod"'), ".dockerfile");
  assert.equal(extractExtension("infra/dockerfile.dev"), ".dockerfile");
  assert.equal(extractExtension("build/GNUmakefile"), ".makefile");

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gw-quotepath-test-"));
  try {
    const repoDir = path.join(tmp, "polyglot-service");
    const outDir = path.join(tmp, "out");
    fs.mkdirSync(repoDir, { recursive: true });
    git(repoDir, ["init", "-b", "main"]);
    git(repoDir, ["config", "core.quotePath", "true"]);

    makeCommit(repoDir, "src/café-route.ts", "export const ok = true;\n", "feat: add unicode route", "2026-03-10T12:00:00Z", "Alex Rivera", "alex@example.invalid");
    makeCommit(repoDir, "deploy/Dockerfile.prod", "FROM node:22-alpine\n", "build: add prod container", "2026-03-11T12:00:00Z", "Alex Rivera", "alex@example.invalid");
    makeCommit(repoDir, "GNUmakefile", "check:\n\t@echo ok\n", "build: add gnumakefile", "2026-03-12T12:00:00Z", "Alex Rivera", "alex@example.invalid");

    execFileSync(process.execPath, [
      CLI, "--dir", repoDir, "--year", "2026", "--author", "alex@example\\.invalid", "--json-only", "--out", outDir,
    ]);
    const report = JSON.parse(fs.readFileSync(path.join(outDir, "wrapped.json"), "utf8"));
    const langNames = report.languages.map((l) => l.name);
    assert.ok(langNames.includes("TypeScript"), `Expected TypeScript in ${langNames}`);
    assert.ok(langNames.includes("Docker"), `Expected Docker in ${langNames}`);
    assert.ok(langNames.includes("Shell"), `Expected Shell in ${langNames}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
