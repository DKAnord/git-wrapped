import { execFileSync } from "node:child_process";
import path from "node:path";
import { sanitizeString } from "./sanitizer.mjs";

const RECORD_SEP = "\x1e";
const FIELD_SEP = "\x1f";
const MAX_BUFFER = 64 * 1024 * 1024;

function runGit(args, cwd) {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: MAX_BUFFER,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    return null;
  }
}

export function detectDefaultAuthorEmail(cwd = process.cwd()) {
  const out = runGit(["config", "--get", "user.email"], cwd);
  const email = out ? out.trim() : "";
  return email.length > 0 ? email : null;
}

export function escapeRegexLiteral(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractExtension(rawPath) {
  let filePath = rawPath.trim();
  // Handle git rename formatting: "src/{old.ts => new.ts}" or "old.ts => new.ts"
  if (filePath.includes("=>")) {
    const braceRename = filePath.match(/^(.*)\{[^}]*=>\s*([^}]*)\}(.*)$/);
    if (braceRename) {
      filePath = `${braceRename[1]}${braceRename[2]}${braceRename[3]}`;
    } else {
      const parts = filePath.split("=>");
      filePath = parts[parts.length - 1].trim();
    }
  }
  const base = path.posix.basename(filePath);
  if (!base) return "";
  const lower = base.toLowerCase();
  if (lower === "dockerfile") return ".dockerfile";
  if (lower === "makefile") return ".makefile";
  const ext = path.posix.extname(lower);
  return ext.length <= 12 ? ext : "";
}

function parseNumstatLine(line) {
  const parts = line.split("\t");
  if (parts.length < 3) return null;
  const added = parts[0] === "-" ? 0 : Number.parseInt(parts[0], 10);
  const deleted = parts[1] === "-" ? 0 : Number.parseInt(parts[1], 10);
  const filePath = parts.slice(2).join("\t");
  const ext = extractExtension(filePath);
  return {
    added: Number.isFinite(added) && added >= 0 ? added : 0,
    deleted: Number.isFinite(deleted) && deleted >= 0 ? deleted : 0,
    ext,
  };
}

export function parseGitLogOutput(raw, repoName) {
  if (!raw || !raw.trim()) return [];
  const commits = [];
  const records = raw.split(RECORD_SEP);

  for (const record of records) {
    const trimmed = record.replace(/^\r?\n/, "");
    if (!trimmed) continue;

    const lines = trimmed.split(/\r?\n/);
    const header = lines[0] || "";
    const fields = header.split(FIELD_SEP);
    if (fields.length < 5) continue;

    const [hash, authorName, authorEmail, isoDate, ...subjectParts] = fields;
    if (!hash || !isoDate) continue;

    const subject = sanitizeString(subjectParts.join(FIELD_SEP).trim());
    let additions = 0;
    let deletions = 0;
    let filesChanged = 0;
    const extStats = {};

    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (!line) continue;
      const stat = parseNumstatLine(line);
      if (!stat) continue;
      additions += stat.added;
      deletions += stat.deleted;
      filesChanged += 1;
      if (stat.ext) {
        if (!extStats[stat.ext]) extStats[stat.ext] = { added: 0, deleted: 0, touches: 0 };
        extStats[stat.ext].added += stat.added;
        extStats[stat.ext].deleted += stat.deleted;
        extStats[stat.ext].touches += 1;
      }
    }

    commits.push({
      repo: repoName,
      hash: hash.trim().slice(0, 12),
      authorName: authorName.trim(),
      authorEmail: authorEmail.trim(),
      isoDate: isoDate.trim(),
      subject,
      additions,
      deletions,
      filesChanged,
      extStats,
    });
  }

  return commits;
}

export function mineRepoTags(repo, year) {
  const raw = runGit(
    [
      "for-each-ref",
      `--format=%(refname:short)${FIELD_SEP}%(creatordate:iso-strict)${FIELD_SEP}%(subject)`,
      "refs/tags",
    ],
    repo.path
  );
  if (!raw || !raw.trim()) return [];

  const minYear = year - 1;
  const maxYear = year + 1;
  const tags = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [name, isoDate, ...subjectParts] = line.split(FIELD_SEP);
    if (!name || !isoDate) continue;
    const y = Number.parseInt(isoDate.slice(0, 4), 10);
    if (y < minYear || y > maxYear) continue;
    tags.push({
      repo: repo.name,
      name: sanitizeString(name.trim()),
      isoDate: isoDate.trim(),
      subject: sanitizeString(subjectParts.join(FIELD_SEP).trim()),
    });
  }
  return tags;
}

export function mineRepository(repo, { year, authorRegex = null } = {}) {
  // Pad window by 2 days on both sides; analyzer filters strictly in target timezone.
  const since = `${year - 1}-12-30T00:00:00Z`;
  const until = `${year + 1}-01-03T23:59:59Z`;

  const format = `${RECORD_SEP}%H${FIELD_SEP}%an${FIELD_SEP}%ae${FIELD_SEP}%aI${FIELD_SEP}%s`;
  const args = [
    "log",
    "HEAD",
    "--no-merges",
    `--since=${since}`,
    `--until=${until}`,
    `--pretty=format:${format}`,
    "--numstat",
  ];

  const raw = runGit(args, repo.path);
  let commits = parseGitLogOutput(raw, repo.name);

  if (authorRegex) {
    commits = commits.filter(
      (c) => authorRegex.test(c.authorEmail) || authorRegex.test(c.authorName)
    );
  }

  const tags = mineRepoTags(repo, year);
  return { commits, tags };
}
