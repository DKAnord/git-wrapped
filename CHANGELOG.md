# Changelog

All notable changes to `git-wrapped` are documented in this file.

## [2.0.0] - 2026-12-20

### Added
- **Zero-install 3-tab browser importer**: Paste Git Log (`macOS/Linux` & `PowerShell`, single or multi-repo, CRLF/rename/binary parsing), opt-in Public GitHub lookup (`<= 12` unauthenticated requests, zero calls on load), and backward-compatible `wrapped.json` (v1 & v2) dropzone.
- **Dual Obsidian Dark / Nordic Editorial Light theme** across the entire story deck, charts, modals, drawer, Share Studio, and print stylesheet (`localStorage` persisted without flash).
- **Year-over-Year (YoY) analytics** (`wrapped.json` schema `2.0.0`): `--no-compare` opt-out, YoY KPI delta pills, monthly overlay toggle, and synthetic 2025 + 2026 demo dataset.
- **Craft & Hygiene metrics**: `commitSizes` (`micro`, `focused`, `substantial`, `mega`), `medianCommitLines`, `atomicCommitPct`, `conventionalPct`, `weekendPct`, `lateNightPct`, `topScopes`, `calendarDetails`, `streaks.weekdayTotals`/`hourTotals`, and expanded language detection (+19 extensions incl. `.astro`, `.zig`, `.ex`, `.tf`, `.nix`, `.prisma`, `.graphql`, `.proto`, `.ps1`, `.bat`).
- **Interactive deck drilldowns**: animated KPI counters, clickable month bars & 52-week calendar cells with keyboard support, Repo search/sort + Repo Deep-Dive drawer, email-free Team Contributors strip, 6-axis Archetype SVG Radar, and filterable Milestones (`All`/`Tags`/`Peak Days`).
- **Multi-format Share Studio**: `1200×675` LinkedIn Card, `1080×1350` 4-slide Carousel (single + staggered batch PNG export), self-contained `840×240` README SVG (copy + download), custom tagline, and **Copy LinkedIn Caption** — with consistent Privacy Mode redaction across all 4 formats.
- **New CLI flags & hardening**: `--branches`, `--exclude` (repeatable substring/glob), `--no-compare`, `--open`, dynamic default year, `128 MB` git buffer, sanitized warning reporting, global SHA deduplication, and author-filtered orphan tag suppression.
- **Expanded secret scrubbing**: dynamic redaction for `npm_`, `sk-ant-`, `pk_live_`, `sk_live_`, `glpat-`, JWTs, and URL basic-auth credentials in both CLI and browser sanitizers.
- **Zero-dependency CI gate & browser parser VM tests**: `scripts/check.mjs` now enforces zero runtime/optional/peer dependencies; added `tests/browser-parsers.test.mjs` and expanded `.github/workflows/ci.yml` smoke checks incl. `npm pack --dry-run`.

### Changed
- Bumped `wrapped.json` schema to `2.0.0` (browser loader remains backward-compatible with `1.0.0`).
- Updated CLI help and docs to reference `npx github:DKAnord/git-wrapped`.

## [1.0.0] - 2026-12-19

### Added
- Initial zero-dependency Node.js 20+ CLI, offline 7-chapter story deck, deterministic 6-archetype classifier, `1200×675` share card canvas, and privacy scrubber.
