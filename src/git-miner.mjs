import { execFileSync } from "node:child_process";
import path from "node:path";
import { sanitizeRepoName, sanitizeString } from "./sanitizer.mjs";

const RECORD_SEP = "\x1e";
const FIELD_SEP = "\x1f";
const MAX_BUFFER = 128 * 1024 * 1024;

function runGitDetailed(args, cwd) {
  try {
    const stdout = execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: MAX_BUFFER,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ok: true, stdout, stderr: "", code: null, message: "" };
  } catch (err) {
    const stderr = typeof err?.stderr === "string" ? err.stderr : "";
    const message = typeof err?.message === "string" ? err.message : "";
    return {
      ok: false,
      stdout: "",
      stderr,
      code: err?.code ?? err?.status ?? null,
      message,
    };
  }
}

function isEmptyRepoError(stderr, message) {
  const combined = `${stderr}\n${message}`.toLowerCase();
  return (
    combined.includes("does not have any commits yet") ||
    combined.includes("bad default revision 'head'") ||
    combined.includes("ambiguous argument 'head'") ||
    combined.includes("unknown revision or path not in the working tree")
  );
}

function formatGitWarning(repo, result, action) {
  const repoLabel = sanitizeRepoName(repo?.name || "repository");
  const stderrFirst = String(result.stderr || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean) || "";
  const combined = `${stderrFirst} ${result.message || ""}`.toLowerCase();

  if (result.code === "ENOBUFS" || combined.includes("maxbuffer")) {
    return sanitizeString(`Skipped ${repoLabel}: git ${action} output exceeded 128 MB buffer`);
  }
  if (combined.includes("dubious ownership")) {
    return sanitizeString(`Skipped ${repoLabel}: dubious ownership (configure git safe.directory)`);
  }

  let detail = stderrFirst || result.message.split(/\r?\n/)[0] || `exit code ${result.code}`;
  if (repo?.path && detail.includes(repo.path)) {
    detail = detail.replaceAll(repo.path, repoLabel);
  }
  return sanitizeString(`Warning (${repoLabel}): git ${action} failed - ${detail.slice(0, 140)}`);
}

export function detectDefaultAuthorEmail(cwd = process.cwd()) {
  const res = runGitDetailed(["config", "--get", "user.email"], cwd);
  const email = res.ok ? res.stdout.trim() : "";
  return email.length > 0 ? email : null;
}

export function escapeRegexLiteral(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function extractExtension(rawPath) {
  let filePath = String(rawPath || "").trim();
  if (filePath.startsWith('"') && filePath.endsWith('"') && filePath.length >= 2) {
    filePath = filePath.replace(/^"+|"+$/g, "").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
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
  filePath = filePath.replace(/^"+|"+$/g, "");
  const base = filePath.split(/[/\\]/).pop() || "";
  if (!base) return "";
  const lower = base.toLowerCase();
  if (lower === "dockerfile" || lower.startsWith("dockerfile.")) return ".dockerfile";
  if (lower === "makefile" || lower === "gnumakefile") return ".makefile";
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

    const [rawHash, authorName, authorEmail, isoDate, ...subjectParts] = fields;
    const fullHash = rawHash ? rawHash.trim() : "";
    if (!fullHash || !isoDate) continue;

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
      fullHash,
      hash: fullHash.slice(0, 12),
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

export function mineRepoTags(repo, year, { includePrevYear = false } = {}) {
  const res = runGitDetailed(
    [
      "-c",
      "core.quotePath=false",
      "for-each-ref",
      `--format=%(refname:short)${FIELD_SEP}%(creatordate:iso-strict)${FIELD_SEP}%(subject)`,
      "refs/tags",
    ],
    repo.path
  );
  if (!res.ok || !res.stdout.trim()) return [];

  const minYear = includePrevYear ? year - 2 : year - 1;
  const maxYear = year + 1;
  const tags = [];
  for (const line of res.stdout.split(/\r?\n/)) {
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

export function mineRepository(
  repo,
  { year, authorRegex = null, allBranches = false, includePrevYear = false } = {}
) {
  const warnings = [];
  // Pad window by 2 days on both sides; analyzer filters strictly in target timezone.
  const startYear = includePrevYear ? year - 2 : year - 1;
  const since = `${startYear}-12-30T00:00:00Z`;
  const until = `${year + 1}-01-03T23:59:59Z`;

  const format = `${RECORD_SEP}%H${FIELD_SEP}%an${FIELD_SEP}%ae${FIELD_SEP}%aI${FIELD_SEP}%s`;
  const args = [
    "-c",
    "core.quotePath=false",
    "log",
    allBranches ? "--all" : "HEAD",
    "--no-merges",
    `--since=${since}`,
    `--until=${until}`,
    `--pretty=format:${format}`,
    "--numstat",
  ];

  const res = runGitDetailed(args, repo.path);
  if (!res.ok) {
    if (!isEmptyRepoError(res.stderr, res.message)) {
      warnings.push(formatGitWarning(repo, res, "log"));
    }
    return { commits: [], tags: [], warnings };
  }

  let commits = parseGitLogOutput(res.stdout, repo.name);
  if (authorRegex) {
    commits = commits.filter(
      (c) => authorRegex.test(c.authorEmail) || authorRegex.test(c.authorName)
    );
    if (commits.length === 0) {
      return { commits: [], tags: [], warnings };
    }
  }

  const tags = mineRepoTags(repo, year, { includePrevYear });
  return { commits, tags, warnings };
}
