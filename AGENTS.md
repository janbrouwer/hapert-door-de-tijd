# Rules for everyone who changes this repo, person or agent

- Never invent a fact, year, location or source.
- Every claim has a source.
- From protected sources, take only facts, in your own words.
- A new source adds a claim and removes none.
- Nothing from `private/` goes into Git, an issue or a pull request.
- Do not edit generated files (`SOURCES.md`, `public/data.json`); change their input.
- Use Yarn through `corepack enable`, never npm.
- No new dependency or abstraction without a clear reason.
- The first line of a commit message and of a pull request title is English and at most 100 characters.
- One topic per branch and pull request, merged with squash.
- Every code file opens with one line saying why it exists and its scope.
- Write docs as lists.
- No em or en dashes.
- Think Dutch texts in Dutch, and have a fresh reader read them before merge.
- Done means: `yarn check`, `yarn test` and `yarn build` pass, and you looked at the viewer at phone width.
