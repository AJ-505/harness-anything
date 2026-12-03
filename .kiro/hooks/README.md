# Kiro hooks for this repository

Each file is one workspace hook. Turn hooks on or off in the Agent Hooks section of the Kiro panel.

| File | Trigger | What it does | Needs |
|---|---|---|---|
| `typecheck-on-save.json` | `PostFileSave`, `.ts` under `src/` | Runs `npm run typecheck` (`tsc -p tsconfig.json`). Tests are not run: the full suite is slow, so run the targeted test file by hand and `npm run check` before a PR. | Node 22.18+, `npm ci` done |
| `em-dash-guard.json` | `PostFileSave`, `.md`, `.ts` or `.json` | Runs a short `node -e` script over `git diff -U0 HEAD` and prints added lines that contain an em dash. Reports only, never edits or blocks. Untracked files are skipped until added to git. | Node, git on PATH |
| `check-reminder-on-stop.json` | `Stop` | Asks the agent, in a few lines, which tests and typecheck it ran, which power docs still need a matching change, and to remove em dashes, code comments and self-attribution. | Nothing extra |
| `prepare-pr-notes.json` | `Manual` | Drafts a PR description from `runs/<run-id>/summary.md`, `runs/<run-id>/step14/phase-N-summary.md` and `git diff --stat`. Treats the summaries as model-written claims, spot-checks them against the diff, reports tests only from evidence, and never commits or pushes. | git |

## Format caveats

kiro.dev could not be opened during research. The format here follows search summaries of kiro.dev and one third-party repo (see `runs/94f78d8c-0aa2-4e3c-9a73-bd16309f69bf/research/results/docs-kiro-hooks.json`).

- Likely right, not confirmed: one JSON file per hook in `.kiro/hooks/`, the wrapper `{"version": "v1", "hooks": [...]}`, the fields `name`, `description`, `trigger`, `matcher`, `action`, `timeout`, `enabled`, and `action.type` of `command` or `agent`.
- Less certain: the exact trigger spellings, and that `matcher` is a regex on the file path. The matchers accept `/` and `\` so they work on Windows paths.
- Least certain: `Manual`. If the panel has no run button for `prepare-pr-notes`, paste its prompt into chat.
- Unknown: which shell runs command hooks on Windows. The commands avoid shell-specific syntax.
- Since IDE 1.0.116 file hooks reportedly also fire on agent writes. None of these hooks writes files, so they cannot trigger themselves.

## Not added

- Running tests on save: the suite is slow and the hook cannot reliably learn the saved path without the unconfirmed stdin event format.
- A blocking guard for comments or commit messages: blocking (exit code 2) is reported only for `PreToolUse`, and its matcher syntax is unconfirmed. The stop reminder covers these rules instead.
