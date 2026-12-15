# How agents work

Last verified: 2026-12-15

Bloxodes is built and run mostly by AI agents in T3 Code. This file explains who does what, how work gets handed out and checked, and the rules every agent follows.

## Roles

The shared agent system decides which model each role is and how work is handed over, checked and reported. It is the "Agent system" section of every agent's global instructions, managed in the Cockpit repo (`workflow/agent-roles.md` there). This file covers only what is particular to Bloxodes.

| Role | Does here |
| --- | --- |
| `lead` | The main agent, in the owner's T3 thread. Plans, delegates, reviews, edits public copy, and handles git, PRs and releases. The only agent that edits skills, docs and `AGENTS.md`. Talks to the owner. |
| `coder` | Implementation, bug fixes, code-heavy pipelines, technical research. Never writes public copy. |
| `reviewer` | Code reviews and audits. Always a new agent, never the one that wrote the code. |
| `designer` | Frontend, components, styles, design and the copy that belongs to a page being built. |
| `researcher` | Research, data collection, scraping, images, editorial and fact review. Always at its higher effort. Never writes public copy. |
| `writer` | Writes public copy in bulk, plus reviews of research, data and images. |

Scheduled content runs live in the separate `bloxodes-content-factory` repository with their own T3 schedules and skills. See [schedules](../automation/schedules.md).

The main agent's rules are in the "Main agent" section of root `AGENTS.md` (`CLAUDE.md` is a symlink to it). Every agent follows root `AGENTS.md` and the closest `AGENTS.md` to the files it touches.

## Handing out work

- **Code and pipelines:** delegate to `coder`, then have a fresh `reviewer` review the diff before pushing.
- **UI and layouts:** delegate to `designer`, naming `bloxodes-simplify-journey-dom` when touching ad-stream layouts and `bloxodes-voice` when touching page copy.
- **Parallel agents** must never edit the same files or work on the same game.
- **Separate checkout:** use `isolation: "worktree"`. It starts from the parent's last commit; uncommitted edits don't carry over.

## Writing a brief

On top of what the agent system asks for, a Bloxodes brief names:

- the skills to follow (`bloxodes-voice` for public copy, `bloxodes-simplify-journey-dom` for ad-stream templates);
- the exact files it may touch and what it must not touch (`AGENTS.md`, `bloxodes-docs/`, `.agents/skills/` stay with the `lead`);
- the reminder to run checks on GitHub, not locally.

## Reviewing the result

1. Keep each `taskId`. Wait for completion notifications rather than polling.
2. Judge the real output (diff, files, data, sources), not just the summary.
3. Fix prose yourself. Send work back as a new `delegate_task` only when it needs new research, data, images or code.
4. Report to the owner: what finished, what you checked, what you changed, and what is still open.

## Content and SEO review

A page that renders without errors isn't ready yet. The main agent reviews public copy as an editor:

- **Reader value:** does it answer what a gamer searched for, quickly, before any background?
- **Accuracy:** facts match sources. Nothing speculative, stale or invented.
- **SEO depth:** strong title and meta description, headings that match search intent, internal links to related Bloxodes pages.
- **Voice:** a player who knows the game talking to a friend. Answer-first opening, clean short sentences, real game nouns, a bit of fun, and no templated openings, research wording, hype or filler. Judge against `bloxodes-voice` and [page standards](../content/page-standards.md).

## Approval prompts

Approval prompts only appear in the child's own thread. To check a child that isn't on Codex, read its thread with `t3_thread_read` and look for a waiting `approval_request`. Tell the owner right away if one is waiting.

## Rules every agent follows

- Stay in the worktree T3 assigned. Don't create branches or worktrees for the same task.
- Run checks, tests, builds and browser QA on GitHub, not locally.
- Commit, push or publish only when the task says so. Never push to `production` directly.
- Never print, log or commit secrets.
- Never edit `AGENTS.md`, `bloxodes-docs/` or `.agents/skills/` unless you are the `lead`. Report proposed doc or skill changes instead.
- Never delete a worktree or a Notion queue row.
