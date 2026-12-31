# AGENTS.md

Rules and gotchas the code does not show, for people and coding agents. Project facts are in the [README](README.md).

## Getting started

Needs Git and Node 24 or later (`.node-version`).

```sh
git clone https://github.com/janbrouwer/hapert-door-de-tijd && cd hapert-door-de-tijd
corepack enable
yarn install
git config core.hooksPath .githooks
```

The checks to run before a pull request: what [`Check` runs](#real-gates).

| I want to change | Start in |
|---|---|
| A check of the repository | `scripts/check-repo.mjs`, `test/scripts/check-repo.test.mjs` |

## Principle: the smallest thing that works

- Solve the case at hand, not the class it belongs to.
- No new dependency or abstraction without a clear reason.

## Commands

| Command | Use it to |
|---|---|
| `yarn test` | run all tests |
| `node scripts/check-repo.mjs` | look for what may never be committed |

## Settled decisions

Change these only with a reason in the pull request.

| Area | Decision | Written down in |
|---|---|---|
| Packages | Yarn through Corepack, never npm or npx | `packageManager` in `package.json` |

## Non-negotiables

- Never invent a fact, year, location or source.
- Every claim has a source.
- From protected sources, take only facts, in your own words.
- A new source adds a claim and removes none.
- What may not be public does not belong in this repo, an issue or a pull request: leave it out and tell the maintainer.
- No living private person in `data/`, an issue, a pull request or a commit, except a credited maker or contributor.
- No phone number and no mail address in `data/`.

## Tests

- A test guards behaviour someone can observe: an exported function, a command, what is on the screen. Never the inside of a module.
- One rule, one test, at the lowest layer that owns it.
- A bug fix starts with a failing test.
- Before a pull request leaves draft, delete the tests that cannot fail in CI or that repeat the signal of another.
- No tests that read back what they just set.

## Changes and removals

- Replacing code deletes the old code in the same change.
- Renaming or removing a file, key or command: update every reference, in the docs too.

## Writing

- English in code, docs, commits and pull requests.
- Dutch on screen and in the texts of the data: think it in Dutch, never translate it, and have a fresh reader read it before merge.
- No em or en dashes.
- Every code file opens with a comment: why it exists and its scope, in one line.
- Names carry the meaning. Any other comment says only a why the code cannot show.
- Docs are lists and tables, with only what a reader acts on or would get wrong without it.
- Never add a `CLAUDE.md` or `.claude/CLAUDE.md`: Claude Code then stops reading this file. The repository check refuses both.

## Commits and pull requests

- One change per branch and pull request, merged with squash.
- The title becomes the first line of the commit: English, at most 100 characters, what changes for the user.
- The description becomes the body of the commit.
- No AI attribution in commits, pull requests or files. The hook refuses it in a commit message.

### What the hooks refuse

| Hook | Refuses |
|---|---|
| `.githooks/commit-msg` | an AI attribution line, an em or en dash, a first line over 100 characters or ending in a full stop |
| `.githooks/pre-commit`, `.githooks/pre-push` | what `node scripts/check-repo.mjs` finds: a tracked file in `private/`, `raw/` or `people/`, a `CLAUDE.md`, an npm lock file, a code file without a header comment, an em or en dash, an image or other binary file outside `public/` (not `docs/viewer.jpg`), a tracked file that `.gitignore` ignores |
| `.githooks/pre-commit` | a binary file outside `public/` that is staged but gone or changed on disk |

## Review checklist

1. One change, no unrelated edits: [Commits and pull requests](#commits-and-pull-requests).
2. Nothing in it that the case at hand does not need: [Principle](#principle-the-smallest-thing-that-works).
3. Every new claim has a source, and nothing is invented: [Non-negotiables](#non-negotiables).
4. Every new image may be published, and nothing private is in it: [Non-negotiables](#non-negotiables).
5. New behaviour has one test, tests of replaced code are gone: [Tests](#tests).
6. Old code and old references are gone: [Changes and removals](#changes-and-removals).
9. A fresh reader read the new Dutch texts: [Writing](#writing).
10. `ci-ok` is green and every thread is resolved: [Real gates](#real-gates).

## Real gates

| Gate | Runs on |
|---|---|
| Git hooks | commit and push, only after `git config core.hooksPath .githooks` |
| `Check` (`.github/workflows/check.yml`) | every pull request, and before a deploy |
| `Deploy` (`.github/workflows/deploy.yml`) | every push to `main`, or started by hand: `Check`, then the site to GitHub Pages |

`Check` fails on:

- a failing `yarn test`
- what `node scripts/check-repo.mjs` finds
- a title or description of a pull request that `.githooks/commit-msg` refuses (not Dependabot's)

### GitHub settings

| Setting | Why |
|---|---|
| Ruleset on `main`: pull request, resolved threads and `ci-ok` required, squash only, no force push, no deletion, no bypass | otherwise a direct push gets in without review |
| Merge: squash only, message from the pull request title and description | `pr-message` checks exactly that text |
| Pages source: GitHub Actions | otherwise the deploy fails or a branch is served |
| Environment `github-pages`: deploys from `main` only | `deploy.yml` can be started by hand on any branch; this is the only lock |
| Actions: read-only default token, may not approve pull requests | safety net for a workflow without `permissions` |
| Actions: approval before a run for all outside contributors | code from a fork runs only after someone looked |
| Actions: only actions made by GitHub | all in use are, pinned by commit; blocks a new one slipping in |
| Secret scanning with push protection | stops known keys at the push, also without hooks; it does not see photos |

### What nothing checks

- The hooks are a help, not the gate: a commit pushed without them is public from the push on, also when `Check` turns red. Squash keeps it off `main`; GitHub keeps the commits of the pull request.
- A pull request from a fork can change the checks themselves: read every change to `.github/`, `.githooks/`, `scripts/` and `package.json` before merging.
- Whether a license or a permission in a record is true.
- Whether a fresh reader read the Dutch texts.
- A name of a living person in free text (a claim, title, note): no check sees it, so the reviewer reads every new text for it.

## What is published

- What you contribute: code falls under [MIT](LICENSE), texts and data under [CC BY 4.0](data/LICENSE.md).

## Gotchas

- Node 25 and later ship without Corepack: use the version in `.node-version`.
- Run `yarn install` in every worktree. Never share `node_modules` between worktrees with a symlink.
