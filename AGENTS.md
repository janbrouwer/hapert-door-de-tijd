# AGENTS.md

Rules and gotchas the code does not show, for people and coding agents. Project facts are in the [README](README.md).

## Getting started

Needs Git, Node 24 or later (`.node-version`), and [uv](https://docs.astral.sh/uv/) for the Python scripts in `pipeline/`: it fetches Python and the packages named at the top of each script.

```sh
git clone https://github.com/janbrouwer/hapert-door-de-tijd && cd hapert-door-de-tijd
corepack enable
yarn install
yarn dev
```

`yarn install` sets `core.hooksPath` to `.githooks` in this clone, in place of your own. Check: `git config core.hooksPath` prints `.githooks`; if not, run `git config core.hooksPath .githooks`.

Before a pull request leaves draft: [Close-out](#close-out).

| I want to change | Start in |
|---|---|
| A record | `data/places/`, `data/sources/`, `data/stories.yaml` |
| A record: keys, and the order of work | [data.md](docs/data.md), [data-places.md](docs/data-places.md), [data-sources.md](docs/data-sources.md), [add-knowledge](.agents/skills/add-knowledge/SKILL.md) |
| Something sent in with an issue | [handle-contribution](.agents/skills/handle-contribution/SKILL.md) |
| A text on screen | `src/texts.js`, `index.html` |
| The viewer | `src/` |
| The viewer: what goes in which folder, and why it works as it does | [architecture.md](docs/architecture.md), [architecture-landscape.md](docs/architecture-landscape.md) |
| A 3D model | `src/landscape/models.js`, `shape` in the record of the place, [data-models.md](docs/data-models.md) |
| A 3D model: the order of work, and what each model rests on | [model-lost-building](.agents/skills/model-lost-building/SKILL.md), [models.md](docs/models.md) |
| A photo viewpoint | `viewpoint` in the record of the photo, `pipeline/photo_pose.py` |
| A photo viewpoint: the order of work | [place-photo-viewpoint](.agents/skills/place-photo-viewpoint/SKILL.md) |
| The wiki | `scripts/wiki.mjs`, `scripts/wiki/` |
| The knowledge graph | `scripts/graph.mjs` |
| The landscape files | `pipeline/`, [pipeline.md](docs/pipeline.md) |
| The landscape files: the format | [landscape-format.md](docs/landscape-format.md) |
| A check of the data | `scripts/data.mjs`, `scripts/data/`, `test/scripts/data/` |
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
| `yarn format`, `yarn lint` | JavaScript and CSS: `yarn format` writes, `yarn lint` checks |
| `yarn format-python` | Python in `pipeline/`: Ruff fixes and formats; needs uv |
| `yarn graph <id>` | print everything known about one record; run `yarn data` first; the first letters of an id list the ids that start the same |
| `node scripts/graph.mjs` | write `public/graph.json` and `public/llms.txt` from `public/data.json` |
| `yarn wiki` | write `public/wiki/`; needs `public/data.json` and `public/graph.json` |
| `yarn build` | make the whole site in `dist/` |
| `yarn preview` | serve `dist/` on this computer |
| `yarn vite preview --host` | look at `dist/` on a phone in the same network |
| `node scripts/check-repo.mjs` | look for what may never be committed |
| `node scripts/check-remote-images.mjs` | by hand: do remote pictures answer |
| `yarn photo-pose` | compute where a photographer stood; subcommands at the top of `pipeline/photo_pose.py` |
| `uv run pipeline/thumbnails.py` | make `public/images/thumbnails/` again after adding or changing an image; commit the result |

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
| Coordinates in the landscape files | metres from `origin`, a point in the Dutch grid | [landscape-format.md](docs/landscape-format.md#grid) |
| Controls | gray, without a UI library | [architecture.md](docs/architecture.md#screen-and-stories) |
| Provenance | one click away, not on the card itself | [architecture.md](docs/architecture.md#screen-and-stories) |
| Format and lint | Biome for JavaScript and CSS; it never sorts imports, because their order is the load order | `biome.jsonc` |

## Non-negotiables

- Never invent a fact, year, location or source.
- Every claim has a source.
- From protected sources, take only facts, in your own words.
- A new source adds a claim and removes none.
- What may not be public does not belong in this repo, an issue or a pull request: leave it out and tell the maintainer.
- A copy in `public/images/` only when `mayPublishImage` allows it, else at most `remoteImage`: [data.md](docs/data.md#publishing).
- Remove the metadata of a photo before it goes in `public/`: the data check finds only some forms of a GPS position.
- No living private person in `data/`, an issue, a pull request or a commit, except a credited maker or contributor.
- No phone number and no mail address in `data/`.

## Tests

- A test guards behaviour someone can observe: an exported function, a command, what is on the screen. Never the inside of a module.
- One rule, one test, at the lowest layer that owns it.
- A bug fix starts with a failing test.
- No tests that read back what they just set.

## Changes and removals

- Replacing code deletes the old code in the same change.
- Renaming or removing a file, key or command: update every reference, in the docs too.
- Never edit `SOURCES.md` or `public/data.json`: change `data/`, `scripts/data.mjs` or `scripts/data/`.
- Never edit `public/graph.json`, `public/llms.txt` or `public/wiki/`: change the script that makes them.
- Never edit `public/landscape/` or `public/subsurface/`: change the script in `pipeline/`.

## Writing

- English in code, docs, commits and pull requests.
- Dutch on screen and in the texts of the data: think it in Dutch, never translate it, and have a fresh reader read it before merge.
- No em or en dashes.
- Every code file opens with a comment: why it exists and its scope, in one line. Not `index.html`: visitors can read its comments.
- Names are English and carry the meaning; Dutch only for the name of a place, a register or a source. Any other comment says only a why the code cannot show.
- At most 400 lines in a code or test file, 16,000 characters in a Markdown file. Longer only with `Limit <number> lines: <why it stays one file>` (or `characters`) in the first ten lines.
- Docs are lists and tables, with only what a reader acts on or would get wrong without it.
- Never add a `CLAUDE.md` or `.claude/CLAUDE.md`: Claude Code then stops reading this file. The repository check refuses both.
- `.claude/skills` is a link to `.agents/skills/` for Claude Code, never a folder of its own.

## Commits and pull requests

- One change per branch and pull request, merged with squash.
- The title becomes the first line of the commit: English, at most 100 characters, what changes for the user.
- The description becomes the body of the commit.
- No AI attribution in commits, pull requests or files. The hook refuses it in a commit message.

### What the hooks refuse

| Hook | Refuses |
|---|---|
| `.githooks/commit-msg` | any co-author line, also for a person; the words `Generated with`; an em or en dash; a first line over 100 characters or ending in a full stop |
| `.githooks/pre-commit`, `.githooks/pre-push` | what `node scripts/check-repo.mjs` [finds](#real-gates) |
| `.githooks/pre-commit` | a failing `yarn lint`; skipped, with a message, in a checkout without `yarn install` |
| `.githooks/pre-commit` | a binary file outside `public/` that is staged but gone or changed on disk |
| `.githooks/pre-commit` | an untracked file in `data/` or `public/` that Git does not ignore; a tracked file in `data/`, `public/` or `SOURCES.md` that differs from what is staged |
| `.githooks/pre-commit`, `.githooks/pre-push` | a failing `yarn check` |
| `.githooks/pre-commit` | without `yarn install`: a commit that changes `data/` or `public/` |

## Close-out

The last commit before a pull request leaves draft, over every file in `git diff --name-only origin/main...HEAD`. After a review round: again for the files that round changed.

| Step | Do |
|---|---|
| 1 | Delete development-only tests. A test is one when you cannot name the future mistake in this repo that turns it red in CI, or when another test turns red on the same mistake: of those two, one stays. |
| 2 | Delete what the work left behind: replaced code, debug output, notes, plans. |
| 3 | Opening comment: says why the file exists, and is still true after this change. |
| 4 | Other comments: delete what repeats the code, tells its history or names a task. Rename or extract before you explain. |
| 5 | Names: English, and clear without reading the body, as in [Writing](#writing). |
| 6 | Docs: rewrite or delete every row this change made false. Add a row only for a why the code cannot show; rejected options go in the pull request description. |
| 7 | Length: split a file where it does two things. Raise a `Limit` only when it does one. |
| 8 | Last, because the steps above change files: `yarn format` (and `yarn format-python` after a change in `pipeline/`), then everything [`Check` runs](#real-gates). |

## Review checklist

What no check sees:

1. One change, no unrelated edits: [Commits and pull requests](#commits-and-pull-requests).
2. Nothing in it that the case at hand does not need: [Principle](#principle-the-smallest-thing-that-works).
3. Every new claim has a source, every new image may be published, nothing private is in it: [Non-negotiables](#non-negotiables).
4. New behaviour has a test, and each new test names a mistake it would catch: [Tests](#tests).
5. Opening comments, other comments and names read well to someone who does not know the change; a new or raised `Limit` has a real reason: [Close-out](#close-out).
6. No doc still says what this change made false: a check sees only files and names that are gone.
7. The viewer and the wiki were looked at on phone width.
8. A fresh reader read the new Dutch texts: [Writing](#writing).
9. `ci-ok` is green and every thread is resolved: [Real gates](#real-gates).

## Real gates

| Gate | Runs on |
|---|---|
| Git hooks | commit and push, only after `yarn install` |
| `Check` (`.github/workflows/check.yml`) | every pull request, and before a deploy |
| `Deploy` (`.github/workflows/deploy.yml`) | every push to `main`, or started by hand: `Check`, then the site to GitHub Pages |

`Check` fails on:

- a `yarn.lock` that `yarn install --immutable` would change
- a failing `yarn lint`
- a failing `yarn check`
- a failing `yarn test`
- a failing `yarn build`
- what `node scripts/check-repo.mjs` finds:
  - a tracked file in `private/`, `raw/` or `people/`, or one that `.gitignore` ignores; a `CLAUDE.md`; an npm lock file
  - an image or other binary file outside `public/` (not `docs/viewer.jpg`)
  - a mail address or the path of a home folder; an em or en dash
  - a code file (not HTML) or hook without an opening comment; a file over its length limit
  - Markdown outside `docs/*.md`, `.agents/skills/`, `README.md`, `AGENTS.md`, `SOURCES.md` and `data/LICENSE.md`
  - a doc that names, in backticks and with its folder, a file that no longer exists, or a name behind it
  - a test that `yarn test` never runs
- no `data.json` in `dist/`
- no graph, `llms.txt` or wiki in `dist/`
- no landscape or soil in `dist/`
- a failing Ruff lint or format check of `pipeline/`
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
- The hooks read the files on disk: a text file outside `data/`, `public/` and `SOURCES.md` that is staged differently gets through, and so does an earlier commit. `Check` reads the pushed files as they end up, not each commit.
- Links in Markdown.
- A pull request from a fork can change the checks themselves: read every change to `.github/`, `.githooks/`, `scripts/` and `package.json` before merging.
- How the viewer and the wiki look: open them at phone width.
- Whether the [close-out](#close-out) was done.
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
- When `yarn data` finds an error, the graph, `public/llms.txt` and the wiki are gone too.
- When the folder `raw/` exists, `yarn data` also writes `raw/photos-without-place.md`: public photos not yet linked to a place.
- Control files in `src/` import each other in circles: use an imported name only inside a function that runs later, otherwise the page stays blank.
- Without `public/landscape/meta.json` the viewer shows a made-up landscape, and `yarn build` does not notice.
- A Dependabot update of Biome can change the format and turn `Check` red: run `yarn format` on its branch.
