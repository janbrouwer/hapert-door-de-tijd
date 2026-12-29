# AGENTS.md

Rules and gotchas the code does not show, for people and coding agents. Project facts are in the [README](README.md).

## Getting started

Needs Git and Node 24 or later (`.node-version`).

```sh
git clone https://github.com/janbrouwer/hapert-door-de-tijd && cd hapert-door-de-tijd
corepack enable
yarn install
git config core.hooksPath .githooks
yarn dev
```

The checks to run before a pull request: what [`Check` runs](#real-gates).

| I want to change | Start in |
|---|---|
| A record | `data/places/`, `data/sources/`, `data/stories.yaml` |
| A text on screen | `src/texts.js`, `index.html` |
| The viewer | `src/` |
| A 3D model | `src/landscape/models.js`, `shape` in the record of the place |
| A check of the data | `scripts/data.mjs`, `test/scripts/data.test.mjs` |
| A check of the repository | `scripts/check-repo.mjs`, `test/scripts/check-repo.test.mjs` |

## Principle: the smallest thing that works

- Solve the case at hand, not the class it belongs to.
- No new dependency or abstraction without a clear reason.

## Commands

| Command | Use it to |
|---|---|
| `yarn dev` | run the viewer on this computer, with newly made data |
| `yarn data` | check the data and write `public/data.json` and `SOURCES.md`; commit `SOURCES.md` |
| `yarn check` | only check the data; also fails when `SOURCES.md` is out of date |
| `yarn test` | run all tests |
| `yarn build` | make the whole site in `dist/` |
| `yarn preview` | serve `dist/` on this computer |
| `yarn vite preview --host` | look at `dist/` on a phone in the same network |
| `node scripts/check-repo.mjs` | look for what may never be committed |

## Settled decisions

Change these only with a reason in the pull request.

| Area | Decision | Written down in |
|---|---|---|
| Packages | Yarn through Corepack, never npm or npx | `packageManager` in `package.json` |
| Hosting | GitHub Pages, in a subfolder: all addresses relative, never one that starts with `/` | `vite.config.js` |
| Images | one rule decides whether an image may be published | `scripts/publish-rule.mjs`, [data.md](docs/data.md#publishing) |
| Contradictions | claims that contradict each other both stay | [data.md](docs/data.md#files) |
| Language of the data | keys and enum values English; ids, file names of images and texts Dutch | [data.md](docs/data.md#files) |
| Coordinates in the data | metres in the Dutch grid (RD, EPSG:28992) | [data.md](docs/data.md#common-forms) |

## Non-negotiables

- Never invent a fact, year, location or source.
- Every claim has a source.
- From protected sources, take only facts, in your own words.
- A new source adds a claim and removes none.
- What may not be public does not belong in this repo, an issue or a pull request: leave it out and tell the maintainer.
- An image goes in `public/images/` only with an open license, or with `license: permission` and who gave it and when.
- Remove the metadata of a photo before it goes in `public/`: the data check finds only some forms of a GPS position.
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
- Never edit `SOURCES.md` or `public/data.json`: change `data/` or `scripts/data.mjs`.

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
| `.githooks/pre-commit` | an untracked file in `data/` or `public/` that Git does not ignore; a tracked file in `data/`, `public/` or `SOURCES.md` that differs from what is staged |
| `.githooks/pre-commit`, `.githooks/pre-push` | a failing `yarn check` |
| `.githooks/pre-commit` | without `yarn install`: a commit that changes `data/` or `public/` |

## Review checklist

1. One change, no unrelated edits: [Commits and pull requests](#commits-and-pull-requests).
2. Nothing in it that the case at hand does not need: [Principle](#principle-the-smallest-thing-that-works).
3. Every new claim has a source, and nothing is invented: [Non-negotiables](#non-negotiables).
4. Every new image may be published, and nothing private is in it: [Non-negotiables](#non-negotiables).
5. New behaviour has one test, tests of replaced code are gone: [Tests](#tests).
6. Old code and old references are gone: [Changes and removals](#changes-and-removals).
7. The viewer was looked at on phone width: [What nothing checks](#what-nothing-checks).
9. A fresh reader read the new Dutch texts: [Writing](#writing).
10. `ci-ok` is green and every thread is resolved: [Real gates](#real-gates).

## Real gates

| Gate | Runs on |
|---|---|
| Git hooks | commit and push, only after `git config core.hooksPath .githooks` |
| `Check` (`.github/workflows/check.yml`) | every pull request, and before a deploy |
| `Deploy` (`.github/workflows/deploy.yml`) | every push to `main`, or started by hand: `Check`, then the site to GitHub Pages |

`Check` fails on:

- a failing `yarn check`
- a failing `yarn test`
- a failing `yarn build`
- what `node scripts/check-repo.mjs` finds
- no `data.json` in `dist/`
- no landscape or soil in `dist/`
- a title or description of a pull request that `.githooks/commit-msg` refuses (not Dependabot's)

### GitHub settings

| Setting | Why |
|---|---|
| Ruleset on `main`: pull request, resolved threads and `ci-ok` required, squash only, no force push, no deletion, no bypass | otherwise a direct push deploys without review |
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
- How the viewer looks: open it at phone width.
- Whether a license or a permission in a record is true.
- Whether a fresh reader read the Dutch texts.
- A name of a living person in free text (a claim, title, note): no check sees it, so the reviewer reads every new text for it.

## What is published

- What may be public, and all licenses: [data.md](docs/data.md#publishing).
- What you contribute: code falls under [MIT](LICENSE), texts and data under [CC BY 4.0](data/LICENSE.md).
- Everything in `public/` goes to the site. `yarn check` refuses files that do not belong there.

## Gotchas

- A pull request of the Dependabot group `viewer-3d` needs a look at the 3D view before merge: the tests do not see the picture.
- Node 25 and later ship without Corepack: use the version in `.node-version`.
- Run `yarn install` in every worktree. Never share `node_modules` between worktrees with a symlink.
- To publish the site again, start `deploy.yml` by hand on `main`. Never re-run an old run: it builds that old commit, so a photo that was taken down would come back.
- When `yarn data` finds an error, it removes `public/data.json`.
- When the folder `raw/` exists, `yarn data` also writes `raw/photos-without-place.md`: public photos not yet linked to a place.
- Control files in `src/` import each other in circles: use an imported name only inside a function that runs later, otherwise the page stays blank.
- Without `public/landscape/meta.json` the viewer shows a made-up landscape, and `yarn build` does not notice.
