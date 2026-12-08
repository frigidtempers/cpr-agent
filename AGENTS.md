# AGENTS.md

Conventions for AI agents working in this repository. Read this before changing code or pushing.

## What this is

A Foundry VTT module that turns GlitchSmith's **Smartphone Widget** into a Cyberpunk RED Agent.
Module ID `cpr-smartphone-agent` (the ID `cpr-agent` belongs to an unrelated registry package).
Targets Foundry **v13–v14** (`compatibility` in `module.json`).

## Layout

- `scripts/` — the module source listed in `module.json` (`scripts/main.js` is the entry point).
  - `scripts/apps/agent-apps.js` — Agent app definitions.
  - `scripts/catalog.js`, `datapool.js`, `race.js`, `server.js`, `store-patch.js` — supporting modules.
- `styles/agent.css` — module styles.
- `module.json` — manifest. `manifest` and `download` point at `raw.githubusercontent.com/.../main/...`.
- `dist/cpr-smartphone-agent.zip` — the release artifact installed by Foundry. It contains
  `module.json`, `README.md`, `scripts/`, `styles/` (not `docs/` or `dist/`).
- `docs/` — design notes, not shipped.

## Never

- Do not commit the private Data Pool (`cpr-companion-data/datapool.json`) or any table-specific content
  from the Companion data. It is licensed for private, non-commercial use and is read at runtime from the
  GM's Data folder.
- Do not rename the module ID or the `smartphone-widget` requirement.
- Do not add a `recommends`/`suggests` entry that breaks installing from the manifest URL.
- Do not force-push, rewrite published history, or push directly to a tag/branch you did not create.

## Git workflow

The maintainer uses **GitHub Desktop** and prefers agents to **commit and push directly**.

1. Check `git status` first. If the tree has changes you did not make, or Desktop has something staged,
   stop and ask instead of stashing, reverting or committing around the maintainer's work.
2. Stage only files related to your change. Never `git add -A` across unrelated edits.
3. Commit in small units with an imperative subject line; add a body when the *why* is not obvious.
4. `git pull --rebase` when `origin/main` has moved, then push. Never force-push.
5. Report the commit hash and push result back to the maintainer.

Environment: `git` comes from GitHub Desktop's bundled install (`~/.local/bin/git.cmd`), `gh` is the
GitHub CLI (`~/.local/bin/gh.cmd`), authenticated as `frigidtempers` with `repo`, `read:org` and `gist`
scopes. Pushing edits under `.github/workflows/` needs the `workflow` scope
(`gh auth refresh -h github.com -s workflow`).

## Releasing

There is no build script. When shipping a version:

1. Bump `version` in `module.json` (semver).
2. Rebuild `dist/cpr-smartphone-agent.zip` from `module.json`, `README.md`, `scripts/` and `styles/`,
   with those paths at the zip root.
3. Update the README if user-facing behaviour changed.
4. Commit the manifest, zip and README together so the manifest's `download` matches the shipped zip.

## Code style

Match the surrounding code: ES modules, 2-space indent, single quotes, no build step or bundler.
Keep user-facing text and README copy in the existing tone (present tense, feature-focused).
