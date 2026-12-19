import fs from "node:fs";
import path from "node:path";

const SKIP_DIRS = new Set([
  "node_modules",
  ".venv",
  "venv",
  "dist",
  "build",
  "target",
  "__pycache__",
  ".cache",
  ".next",
  ".nuxt",
  "coverage",
  "vendor",
  ".git",
]);

function hasGitEntry(dirPath) {
  try {
    const stat = fs.lstatSync(path.join(dirPath, ".git"));
    return stat.isDirectory() || stat.isFile();
  } catch {
    return false;
  }
}

function safeRealpath(targetPath) {
  try {
    return fs.realpathSync(targetPath);
  } catch {
    return null;
  }
}

function walkDirectory(currentDir, depth, maxDepth, visited, found, seenRepos) {
  const real = safeRealpath(currentDir);
  if (!real || visited.has(real)) return;
  visited.add(real);

  if (hasGitEntry(real)) {
    if (!seenRepos.has(real)) {
      seenRepos.add(real);
      found.push({
        name: path.basename(real),
        path: real,
      });
    }
    // Stop descending once inside a git repo to skip nested .git folders/worktrees.
    return;
  }

  if (depth >= maxDepth) return;

  let entries;
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const childPath = path.join(currentDir, entry.name);

    let isDir = entry.isDirectory();
    if (entry.isSymbolicLink()) {
      try {
        isDir = fs.statSync(childPath).isDirectory();
      } catch {
        continue;
      }
    }
    if (!isDir) continue;

    walkDirectory(childPath, depth + 1, maxDepth, visited, found, seenRepos);
  }
}

export function discoverRepos(roots, { maxDepth = 3 } = {}) {
  const normalizedDepth = Number.isInteger(maxDepth) && maxDepth >= 0 ? maxDepth : 3;
  const visited = new Set();
  const seenRepos = new Set();
  const found = [];

  for (const root of roots) {
    const absRoot = path.resolve(root);
    let stat;
    try {
      stat = fs.statSync(absRoot);
    } catch {
      continue;
    }
    if (!stat.isDirectory()) continue;
    walkDirectory(absRoot, 0, normalizedDepth, visited, found, seenRepos);
  }

  found.sort((a, b) => a.name.localeCompare(b.name) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  // Build stable opaque ids without exposing full filesystem paths in reports.
  return found.map((repo, idx) => ({
    id: `repo-${String(idx + 1).padStart(3, "0")}-${repo.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    name: repo.name,
    path: repo.path,
  }));
}
