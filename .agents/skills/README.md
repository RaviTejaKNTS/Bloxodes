# Skills

The skill folders are grouped by the kind of work they do. The flat `bloxodes-*` entries in this folder are relative symlinks, so skill names stay stable. `.claude/skills/` links to the same entries.

- `shared/voice`: `bloxodes-voice`, the house voice for every public word.
- `shared/release-and-review`: `bloxodes-release-e2e` (production PR and content releases) and `bloxodes-simplify-journey-dom` (Mediavine ad-friendly DOM layout).

Content-authoring skills for articles, Roblox wikis and collections, franchise wikis and collections, codes pages and monthly stats reports live in the separate `bloxodes-content-factory` repository.

Keep existing skill names. When you add a grouped skill that needs discovery, add a flat relative symlink here and in `.claude/skills/`.

## How we write skills and docs

Agents copy the tone of what they read. If a skill reads like a legal contract, the pages it produces will too. So skills and docs follow the same spirit as our public copy: clear, friendly, direct and easy to scan.

- **Open with the job.** One or two plain sentences on what the skill is for and what "done" looks like.
- **Scannable structure.** Short sections, clear headings, bullets for rules, numbered lists for ordered steps, tables for comparisons.
- **Talk to the agent as "you."** Contractions are fine. Plain words beat formal ones ("use," not "utilize").
- **Say what we want first,** then what to avoid. Save "never" for real hard rules, and give a short reason when it isn't obvious.
- **One rule, one place.** Don't paste the same block into several skills. Link to the owner instead. The voice lives in `bloxodes-voice`, page standards in `bloxodes-docs/content/page-standards.md`, and repo rules in the closest `AGENTS.md`.
- **Show, don't just tell.** A short before/after example teaches more than a paragraph of rules.
- **Keep the exact stuff exact.** Commands, paths, field names, JSON shapes, thresholds and env names stay precise and in code formatting.
- **No em dashes,** no hype and no filler, same as public copy.
- **Writing-facing skills point to `bloxodes-voice`.**
