I wanted a developer year-in-review for my git history without connecting OAuth, uploading private repo names, or installing 200 MB of packages.

So I shipped **git-wrapped v2.0.0** — zero runtime dependencies, zero telemetry, 100% offline-first:

- **Try it in 10 seconds inside your browser** (3 modes): Paste a one-line `git log` command (macOS/Linux or PowerShell), run an opt-in zero-token public GitHub lookup (`<= 12` requests, zero calls on page load), or drop in a `wrapped.json`
- **Obsidian Dark & Nordic Editorial Light** 7-chapter story deck with **Year-over-Year (YoY)** overlays, clickable month & 52-week calendar drilldowns, a **Repo Deep-Dive drawer**, and a **6-axis Archetype Radar**
- **Craft & hygiene metrics**: commit-size buckets (`micro` to `mega`), median lines, atomic %, Conventional Commit %, top scopes, and 50+ languages (incl. Astro, Zig, Elixir, Terraform, Nix, Prisma, GraphQL, Protobuf)
- **Multi-format Share Studio**: `1200×675` LinkedIn Card, `1080×1350` **4-slide Carousel** PNG kit, self-contained `840×240` **README SVG**, and one-click **LinkedIn Caption** — with **Privacy Mode** redacting repo names across every export

Under the hood: read-only `execFileSync("git", ...)` (`--branches`, `--exclude`, `--no-compare`, `--anonymize-repos`, `--open`), global SHA dedup, and dynamic secret scrubbing for emails, paths, private IPs, JWTs, basic-auth URLs, and common token prefixes.

Try it right now:

```bash
npx github:DKAnord/git-wrapped
```

- Live Demo: https://dkanord.github.io/git-wrapped/
- GitHub Repo: https://github.com/DKAnord/git-wrapped

#OpenSource #Git #DeveloperTools #NodeJS #PrivacyFirst #YearInReview
