# git-wrapped

A zero-runtime-dependency Node.js 20+ CLI and offline browser deck that turns git history into a **7-Chapter Story Deck**, **YoY & Craft Analytics**, a **4-Slide LinkedIn Carousel**, and a **`840×240` README SVG Studio**.

No accounts. No OAuth tokens. No cloud uploads. No external CDNs.

## Live Demo & Zero-Install Web Modes

Open **[dkanord.github.io/git-wrapped](https://dkanord.github.io/git-wrapped/)** (source: **[github.com/DKAnord/git-wrapped](https://github.com/DKAnord/git-wrapped)**) or open [`docs/index.html`](./docs/index.html) directly in any browser to explore the synthetic `Alex Rivera / @alex-builds` 2026 showcase — then click **Try Your Repos** to analyze your own history across 3 modes:

1. **Paste Git Log (100% Local)** — Copy a generated one-line `macOS/Linux` or `PowerShell` command (single repo or folder of repos), paste the output, and parse it strictly inside your browser tab (supports CRLF, renames, binary diffs, SHA dedup, YoY, and optional anonymization).
2. **Public GitHub (Opt-In, Zero Token)** — Enter a public GitHub username to fetch up to 10 non-fork repos via the unauthenticated public API (`<= 12` requests, **zero network calls on page load**). Hit a rate limit or want private repos? Switch to Paste Git Log in one click.
3. **Load `wrapped.json` (100% Local)** — Drag and drop a CLI-generated `wrapped.json` (v1.0.0 or v2.0.0) directly into the browser tab with zero uploads.

To regenerate the offline showcase locally:

```bash
npm run build:docs
```

## Quick Start (CLI)

```bash
# Scan your current directory (default: current year, configured git user.email)
npx github:DKAnord/git-wrapped

# Scan multiple folders across all branches, exclude sandboxes, anonymize repos, and open report
npx github:DKAnord/git-wrapped --dir ./projects --dir ./oss --branches --exclude "*-sandbox" --anonymize-repos --handle "@you" --open

# Generate synthetic 2026 showcase report (with 2025 YoY comparison) without scanning disk
npx github:DKAnord/git-wrapped --demo --out ./git-wrapped-report

# Export JSON only (load it later inside the browser dropzone)
npx github:DKAnord/git-wrapped --dir ./projects --json-only
```

> Once published to npm, `npx git-wrapped` will also work directly alongside `npx github:DKAnord/git-wrapped`.

## Architecture

```mermaid
flowchart LR
  A["Local Git Repos"] --> B["src/scanner.mjs\n(Safe Discovery + Exclude Globs)"]
  B --> C["src/git-miner.mjs\n(Read-Only git log / tags, 128 MB buffer)"]
  C --> D["src/sanitizer.mjs\n(Dynamic Privacy Scrubber + Anonymizer)"]
  D --> E["src/metrics.mjs + src/analyzer.mjs\n(SHA Dedup, YoY, Craft, Scopes, Heatmap)"]
  E --> F["src/archetype.mjs\n(6 Builder Archetypes)"]
  F --> G["src/renderer.mjs\n(Single-File Offline HTML Bundle)"]
  G --> H["wrapped.json\n(Schema v2.0.0)"]
  G --> I["index.html\n(Dark/Light Deck + Carousel + SVG Studio)"]
```

## CLI Flags

| Flag | Default | Description |
| --- | --- | --- |
| `--dir <path>` | `.` | Root directory to scan for git repos (repeatable) |
| `--max-depth <n>` | `3` | Maximum recursive directory depth |
| `--exclude <pattern>` | none | Exclude repos by case-insensitive substring or `*` glob (repeatable) |
| `--year <YYYY>` | current year (`2026` in `--demo`) | Target calendar year (`1970`–`2100`) |
| `--branches` | `false` | Scan all branches (`--all`) instead of `HEAD` only |
| `--author <regex>` | `git config user.email` | Case-insensitive regex matching author name/email |
| `--all-authors` | `false` | Include commits from every author |
| `--tz <IANA>` | system / `UTC` | IANA timezone for dates and the `7×24` rhythm heatmap |
| `--anonymize-repos` | `false` | Deterministic pseudonyms (`Project Alpha`, `Project Beta`, …) |
| `--no-compare` | `false` | Disable year-over-year comparison against `year - 1` |
| `--title <str>` | `Git Wrapped <year>` | Custom report title |
| `--handle <str>` | `@builder` | Display handle rendered in the story deck and share studio |
| `--out <dir>` | `./git-wrapped-report` | Output directory |
| `--demo` | `false` | Synthetic showcase dataset (zero disk scan, includes YoY) |
| `--json-only` | `false` | Write `wrapped.json` only (skip `index.html`) |
| `--open` | `false` | Open generated `index.html` safely in the default browser |
| `-h`, `--help` | — | Show CLI help |
| `-v`, `--version` | — | Show version |

## 7-Chapter Story Deck (Dark & Light Themes)

Switch seamlessly between **Obsidian Dark** and **Nordic Editorial Light** (persisted in `localStorage` without flash), navigate with `←` / `→` / `Space` / `1`–`7`, touch swipe, **Full Overview** mode, or **Print / Save PDF**:

1. **Opening Cover** — Year-in-commits hero summary, animated KPI counters, optional YoY delta pills, sanitized warnings banner, and quick **Try Your Own Repos** launcher.
2. **Velocity & Momentum** — 12-month interactive bar chart with **Compare prev year** YoY overlay, click/keyboard month drill-down strip, and clickable biggest shipping days.
3. **Shipping Rhythm** — `7×24` day×hour heatmap, streaks, weekend/late-night percentages, labeled 52-week contribution calendar, and click/keyboard day drill-down strip.
4. **Languages & Craft** — 2×2 grid covering extension-based languages (50+ extensions incl. Astro, Zig, Elixir, Terraform, Nix, Prisma, GraphQL, Protobuf), Conventional Commit work-type mix, **Commit Size Hygiene** (`micro`/`focused`/`substantial`/`mega`, median lines, atomic %, conventional %), and **Top Conventional Scopes**.
5. **Repositories** — Live search & sort toolbar (`Commits`, `Lines`, `Active Days`, `Tags`), clickable repo cards opening the **Repo Deep-Dive Drawer** (sparkline, work-type mix, date span, release tags, top highlights), plus email-free Team Contributors strip when multiple authors are present.
6. **Archetype & Milestones** — Deterministic classification across 6 builder archetypes, a **6-axis SVG Radar chart**, score breakdown, and filterable Milestones (`All`, `Tags`, `Peak Days`).
7. **Share Studio** — Export four formats with **Obsidian Dark / Editorial Light**, editable handle, custom tagline, and **Privacy Mode** (redacting repo names everywhere):
   - **`1200×675` LinkedIn Card** (PNG)
   - **`1080×1350` 4-Slide Carousel** (Cover, Velocity & YoY, Rhythm & Craft, Portfolio & Milestones — single or staggered batch PNG download)
   - **`840×240` README SVG Card** (self-contained hex/opacity XML, Copy SVG & Download SVG)
   - **Copy LinkedIn Caption** (ready-to-paste plain text honoring Privacy Mode)

## Privacy Guarantee

- **Read-only local execution**: uses `execFileSync("git", ...)` directly with no shell interpolation and never mutates repositories.
- **Zero background network traffic**: no telemetry, no Google Fonts, no external CDN scripts or images; Public GitHub mode runs strictly on explicit button click.
- **Dynamic scrubbing (CLI + Browser)**: `src/sanitizer.mjs` and `web/js/loader.js` scrub emails, user/system paths, private LAN/tailnet IPs, bearer headers, URL basic-auth credentials, JWTs, and common token prefixes (`ghp_`, `github_pat_`, `gho_`, `ghs_`, `ghu_`, `npm_`, `sk-ant-`, `pk_live_`, `sk_live_`, `glpat-`, `sk-`, `AKIA`, `AIza`, `xox*`) before writing or displaying data.
- **Zero leaked emails & orphan tags**: contributor summaries never include emails, and author-filtered CLI runs suppress tags from repos with zero matching commits.
- **Cross-format Privacy Mode**: toggle **Hide Repo Names** in Share Studio to redact repo names across the `1200×675` card, all 4 carousel slides, the `840×240` README SVG, and the LinkedIn caption.

## Verification

```bash
npm run check
npm run build:docs
npm pack --dry-run
```

Enforces `< 400` lines across every authored `.js`, `.mjs`, `.css`, `.py`, and `.sql` file, verifies zero runtime dependencies and zero external CDN references, and runs the full `node:test` suite (unit, real temp-repo CLI integration, browser parser VM tests, and privacy/clean-room gates).

## License

[MIT](./LICENSE)
