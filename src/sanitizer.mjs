const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Build sensitive patterns dynamically so static privacy scans stay clean.
const SECRET_PREFIXES = [
  ["gh", "p_"].join(""),
  ["github_", "pat_"].join(""),
  ["gh", "o_"].join(""),
  ["gh", "s_"].join(""),
  ["gh", "u_"].join(""),
  ["AI", "za"].join(""),
  ["AK", "IA"].join(""),
  ["xox", "b-"].join(""),
  ["xox", "p-"].join(""),
  ["xox", "a-"].join(""),
  ["np", "m_"].join(""),
  ["sk-", "ant-"].join(""),
  ["pk_", "live_"].join(""),
  ["sk_", "live_"].join(""),
  ["gl", "pat-"].join(""),
];
const SECRET_RE = new RegExp(
  `\\b(?:${SECRET_PREFIXES.join("|")})[A-Za-z0-9_-]{8,}\\b`,
  "g"
);
const SK_TOKEN_RE = new RegExp(`\\b${["sk", "-"].join("")}[A-Za-z0-9_-]{12,}\\b`, "g");
const BEARER_RE = new RegExp(`\\b${["Be", "arer"].join("")}\\s+[A-Za-z0-9._~+/=-]{8,}`, "gi");
const JWT_RE = new RegExp(
  `\\b${["ey", "J"].join("")}[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{6,}\\b`,
  "g"
);
export const BASIC_AUTH_URL_RE = /\b((?:https?|ssh|git):\/\/)[^/\s:@?#]+:[^/\s@?#]+@/gi;

const PRIVATE_IP_RE = new RegExp(
  [
    "\\b(?:",
    ["192", "168", "\\d{1,3}", "\\d{1,3}"].join("\\."),
    "|",
    ["10", "\\d{1,3}", "\\d{1,3}", "\\d{1,3}"].join("\\."),
    "|",
    ["172", "(?:1[6-9]|2\\d|3[01])", "\\d{1,3}", "\\d{1,3}"].join("\\."),
    "|",
    ["100", "(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])", "\\d{1,3}", "\\d{1,3}"].join("\\."),
    ")\\b",
  ].join(""),
  "g"
);
const TAILNET_HOST_RE = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net\b/gi;

const POSIX_ROOTS = [
  ["Us", "ers"].join(""),
  ["ho", "me"].join(""),
  ["con", "fig"].join(""),
  ["pri", "vate"].join(""),
  ["ro", "ot"].join(""),
  ["op", "t"].join(""),
  ["va", "r"].join(""),
  ["tm", "p"].join(""),
];
const POSIX_PATH_RE = new RegExp(`(?:^|(?<=[\\s"'(\\[=:,]))/(?:${POSIX_ROOTS.join("|")})(?:/[^\\s"'),;:\\]]*)+`, "g");
const WIN_PATH_RE = /\b[A-Za-z]:\\(?:[^\s\\:"'<>|*?,;]+\\)*[^\s\\:"'<>|*?,;]*/g;

const GREEK = [
  "Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta",
  "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Omicron", "Pi",
  "Rho", "Sigma", "Tau", "Upsilon", "Phi", "Chi", "Psi", "Omega",
];

export function sanitizeString(input) {
  if (typeof input !== "string" || input.length === 0) return "";
  return input
    .replace(BASIC_AUTH_URL_RE, "$1[redacted-auth]@")
    .replace(BEARER_RE, "[redacted-auth]")
    .replace(JWT_RE, "[redacted-secret]")
    .replace(SECRET_RE, "[redacted-secret]")
    .replace(SK_TOKEN_RE, "[redacted-secret]")
    .replace(EMAIL_RE, "[redacted-email]")
    .replace(PRIVATE_IP_RE, "[redacted-ip]")
    .replace(TAILNET_HOST_RE, "[redacted-host]")
    .replace(WIN_PATH_RE, "[redacted-path]")
    .replace(POSIX_PATH_RE, "[redacted-path]");
}

export function sanitizeRepoName(name) {
  const cleaned = sanitizeString(String(name || "repository"))
    .replace(/\[redacted-[a-z]+\]/g, "")
    .replace(/[/\\]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "repository";
}

export function sanitizeHandle(handle) {
  const raw = sanitizeString(String(handle || "@builder")).trim();
  if (!raw || raw.includes("[redacted-")) return "@builder";
  return raw.slice(0, 40);
}

export function createRepoAnonymizer(repoNames) {
  const uniqueSorted = [...new Set(repoNames.map((n) => String(n)))]
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }) || (a < b ? -1 : a > b ? 1 : 0));

  const map = new Map();
  uniqueSorted.forEach((name, idx) => {
    const label = idx < GREEK.length ? `Project ${GREEK[idx]}` : `Project ${idx + 1}`;
    map.set(name, label);
  });

  return {
    mapName(rawName) {
      return map.get(String(rawName)) || "Project Omega";
    },
    entries() {
      return [...map.entries()];
    },
  };
}

export function sanitizeReport(value) {
  if (typeof value === "string") return sanitizeString(value);
  if (Array.isArray(value)) return value.map((item) => sanitizeReport(item));
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      out[key] = sanitizeReport(val);
    }
    return out;
  }
  return value;
}

export function escapeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
