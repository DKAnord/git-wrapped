I wanted a year-in-review for my git history without connecting GitHub OAuth, uploading private repo names, or installing 200 MB of dependencies.

So I built **git-wrapped** — a zero-runtime-dependency Node.js CLI that runs 100% locally and generates:

- A self-contained offline **7-Chapter Story Deck** (velocity, `7×24` day×hour rhythm heatmap, streaks, languages, Conventional Commit mix, repo sparklines, and release tag milestones)
- A deterministic **Builder Archetype** classifier (`Midnight Architect`, `Dawn Sprinter`, `Weekend Shipper`, `Refactor Surgeon`, `Polyglot Builder`, `Steady Craftsperson`)
- A **`1200×675` Share Card Studio** rendered straight to HTML5 Canvas PNG with **Obsidian Dark / Editorial Light** themes, editable handle, and one-click **Privacy Mode** to redact repo names
- A built-in **`Load wrapped.json` dropzone** so anyone can inspect their own report locally inside the browser tab with zero uploads

Under the hood, it sticks to boring, trustworthy primitives:
- Read-only `execFileSync("git", ...)` across your local folders (skipping `node_modules`, build output, nested `.git`, and symlink loops)
- Automatic scrubbing of emails, absolute paths, private IPs, and common token/auth prefixes before writing JSON or HTML
- Optional `--anonymize-repos` for deterministic `Project Alpha` / `Project Beta` pseudonyms
- Zero external CDNs, zero Google Fonts, zero runtime packages

One command to try the synthetic showcase:

```bash
node bin/git-wrapped.mjs --demo --out ./git-wrapped-report
```

- Live Demo: https://dkanord.github.io/git-wrapped/
- GitHub Repo: https://github.com/DKAnord/git-wrapped

#OpenSource #Git #DeveloperTools #NodeJS #PrivacyFirst #YearInReview
