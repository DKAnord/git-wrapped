# git-wrapped

A zero-runtime-dependency Node.js 20+ CLI that turns your local git history into a self-contained, offline **7-Chapter Story Deck** and a **`1200×675` LinkedIn Share Card Studio**.

No accounts. No OAuth tokens. No cloud uploads. No external CDNs.

## Live Demo

Try the hosted demo at **[dkanord.github.io/git-wrapped](https://dkanord.github.io/git-wrapped/)** (source: **[github.com/DKAnord/git-wrapped](https://github.com/DKAnord/git-wrapped)**), or open [`docs/index.html`](./docs/index.html) directly in any browser to explore the synthetic `Alex Rivera / @alex-builds` 2026 showcase — complete with the interactive 7-chapter deck, Full Overview mode, local `wrapped.json` dropzone, and `1200×675` PNG export studio.

To regenerate the demo locally:

```bash
npm run build:docs
```

## Quick Start

```bash
# Scan your current directory (default: year 2026, configured git user.email)
npx git-wrapped

# Scan multiple directories with deterministic repo pseudonyms
npx git-wrapped --dir ./projects --dir ./oss --year 2026 --anonymize-repos --handle "@you"

# Generate synthetic showcase report without scanning disk
node bin/git-wrapped.mjs --demo --out ./git-wrapped-report

# Export JSON only (load it later inside the browser dropzone)
node bin/git-wrapped.mjs --dir ./projects --json-only
```

## Architecture

```mermaid
flowchart LR
  A["Local Git Repos"] --> B["src/scanner.mjs\n(Safe Discovery)"]
  B --> C["src/git-miner.mjs\n(Read-Only git log / tags)"]
  C --> D["src/sanitizer.mjs\n(Privacy Scrubber + Anonymizer)"]
  D --> E["src/analyzer.mjs\n(Velocity, 7x24 Heatmap, Streaks)"]
  E --> F["src/archetype.mjs\n(6 Builder Archetypes)"]
  F --> G["src/renderer.mjs\n(Inline Offline Bundle)"]
  G --> H["wrapped.json\n(Portable Local Data)"]
  G --> I["index.html\n(7-Chapter Deck + 1200x675 Canvas)"]
```

## CLI Flags

| Flag | Default | Description |
| --- | --- | --- |
| `--dir <path>` | `.` | Root directory to scan for git repos (repeatable) |
| `--max-depth <n>` | `3` | Maximum recursive directory depth |
| `--year <YYYY>` | `2026` | Target calendar year (`1970`–`2100`) |
| `--author <regex>` | `git config user.email` | Case-insensitive regex matching author name/email |
| `--all-authors` | `false` | Include commits from every author |
| `--tz <IANA>` | system / `UTC` | IANA timezone for dates and the `7×24` rhythm heatmap |
| `--anonymize-repos` | `false` | Deterministic pseudonyms (`Project Alpha`, `Project Beta`, …) |
| `--title <str>` | `Git Wrapped <year>` | Custom report title |
| `--handle <str>` | `@builder` | Display handle rendered in the story deck and share card |
| `--out <dir>` | `./git-wrapped-report` | Output directory |
| `--demo` | `false` | Synthetic showcase dataset (zero disk scan) |
| `--json-only` | `false` | Write `wrapped.json` only (skip `index.html`) |
| `-h`, `--help` | — | Show CLI help |
| `-v`, `--version` | — | Show version |

## 7-Chapter Story Deck

1. **Opening Cover** — Year-in-commits hero summary, key KPIs, quick jumps, and local JSON loader.
2. **Velocity & Momentum** — 12-month interactive bar/trend chart, line deltas, and top 5 shipping days.
3. **Shipping Rhythm** — `7×24` day×hour heatmap, longest/latest streaks, and 52-week contribution calendar.
4. **Languages & Craft** — Extension-based language breakdown and Conventional Commit work-type mix.
5. **Repositories** — Portfolio breakdown cards with commit shares, `+/-` deltas, tags, and inline sparklines.
6. **Archetype & Milestones** — Deterministic classification across 6 builder archetypes plus release tags and bursts.
7. **Share Card Studio** — Live `1200×675` Canvas PNG export with **Obsidian Dark / Editorial Light** themes, editable display handle, and **Hide Repo Names (Privacy Mode)**.

Navigation supports `←` / `→` / `Space`, mobile touch swipe, topbar progress tabs, **Full Overview** vertical mode, and **Print / Save PDF**.

## Privacy Guarantee

- **Read-only local execution**: uses `execFileSync("git", ...)` directly with no shell interpolation and never mutates repositories.
- **Zero network traffic**: no telemetry, no API calls, no Google Fonts, and no external CDN scripts or images.
- **Automatic scrubbing**: `src/sanitizer.mjs` redacts email addresses, user/system absolute paths, private LAN/tailnet IP ranges, and common token/auth prefixes before writing JSON or HTML.
- **File paths stay local**: `--numstat` entries are collapsed immediately to file extensions; raw file paths never enter the report.
- **Share-safe controls**: run with `--anonymize-repos` for deterministic pseudonyms, or toggle **Hide Repo Names (Privacy Mode)** right inside the Share Card Studio before downloading the PNG.
- **In-browser JSON dropzone**: drag and drop `wrapped.json` onto the live demo page to inspect your own report strictly inside your browser tab with zero uploads.

## Verification

```bash
npm run check
```

Enforces `< 400` lines across every authored `.js`, `.mjs`, `.css`, `.py`, and `.sql` file, verifies zero external CDN references, and runs the full `node:test` suite (unit, real temp-repo CLI integration, and privacy/clean-room tests).

## License

[MIT](./LICENSE)
