# Skills

Last verified: 2026-12-15

Skills are step-by-step playbooks agents load for a job. They live in `.agents/skills/`, grouped by kind of work. The flat `bloxodes-*` entries at the top of that folder are relative symlinks to the grouped folders, so skill names stay stable. Claude loads the same skills through `.claude/skills/`.

## The tree

| Folder | Skills |
| --- | --- |
| `shared/voice` | `bloxodes-voice`: the house voice for every public word. |
| `shared/release-and-review` | `bloxodes-release-e2e` (production PR and content releases), `bloxodes-simplify-journey-dom` (ad-friendly page layout). |

Content-authoring skills for articles, Roblox wikis and collections, franchise wikis and collections, codes pages and monthly stats reports live in the separate `bloxodes-content-factory` repository (`~/projects/bloxodes-content-factory` on the Macs, `/srv/data/projects/bloxodes-content-factory` on the homelab).

## Writing skills and docs

Agents copy the tone of what they read, so skills and docs follow the same spirit as our public copy. `.agents/skills/README.md` has the full guide. In short:

- Open with the job and what "done" looks like.
- Use short sections, bullets for rules, numbered lists for steps and tables for comparisons.
- Talk to the agent as "you". Plain words, no hype, no em dashes.
- Say what we want first, then what to avoid. Save "never" for real hard rules.
- One rule, one place. Link to the owner instead of copying a block.
- Keep commands, paths, fields and thresholds exact, in code formatting.
- Writing skills point to `bloxodes-voice`.

When you add a grouped skill, add its flat symlink in `.agents/skills/` and `.claude/skills/`.
