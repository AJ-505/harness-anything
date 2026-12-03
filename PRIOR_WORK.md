# Prior work

This file records the code in this repository that existed before Harness Anything.

## Imported from OSA

- Source: https://github.com/Kaide-LABS/osa (MIT)
- The repository's first commit (`3c296f2`) is based on OSA v0.5.0 (`c8ecd5a`, 24 October 2026), with changes to
  four files: `src/adapters/opencode-cli.ts`, `src/adapters/opencode-cli.test.ts`, `src/osa/untrusted.ts` and
  `src/osa/untrusted.test.ts`.
- Commit `745da69` brings the rest up to OSA `main` at `49efd2b` (28 November 2026) and keeps those four files.
- This covers the base harness: the plan, spec and build pipeline, provider adapters, research, memory, code index,
  MCP server, tests, evals and the documents under `docs/osa/`.

## Carried from OSA after the base (2026-12-03)

- Source: https://github.com/Kaide-LABS/osa (MIT), the same project as above. Written by the same owner between
  28 November and 2 December 2026, after the `49efd2b` base.
- Range: OSA's first-parent steps `49efd2b..0ee1bdc` (branch `feat/retry-roles-redteam`), plus `acdeca8`
  (branch `feat/swarm-into-osa`, user-level config) and `52d0307` (branch `feat/stop-leaving-files`, capture commit).
  Left out: the SW5 build swarm merge and its fixes (`f5f9dd4`, `67761db`, `9b82257`, `2159eb7`), the item 7 tidy
  (`74a99db`, `a814cce`), OSA's `runs/` records, its root `BUILD_COMPLETE.md`, `docs/previous-builds/` and `evals/sw5/`.
- Method: one cherry-pick per OSA step on branch `carry/osa-into-harnessify`; each commit names the OSA commit it
  came from ("Carried from OSA <id>"). OSA's README changes went into `docs/osa/OSA_README.md`, not this README.
- What each batch brought:
  - B1 (`c9080f8`, `84a4596`, `2cb4bbb`, `9d56718`, `51e0ab8`, `b65906c`): network-outage turn retry, executor audit
    pass, OpenCode reply-ends-on-text, per-role seats (`roles`), red-team agent (off by default), exact-turn resume
    with the turn ledger, session ids, stall detection, process-tree kill, cut-off work, keeping the operator's
    CLAUDE.md out of headless runs, builder "completed" and "no questions" rules.
  - B2 (`913a746`): per-run measurements, test-command detection and approval, per-phase suite gate, process level
    and light runs, acceptance-criteria mapping check, parallel-parts scaffolding (off). See `docs/osa/MEASURING.md`,
    `docs/osa/DEFAULT_CHANGES.md`, `docs/osa/PARALLEL_PARTS.md`.
  - B3 (`ee5d9da`, `ef8cc4e`, `8511cea`, `7e2ee95`, `3b6255a`): resume fixes, provider pool and scheduler, research
    swarm (only with a pool), limit handling and fallback (off by default).
  - B4 (`aa4cfec`, `b5052e6`, `272a677`): spec swarm (only with a pool), SW5 foundations (not wired into any run),
    approval of every risky spec assumption.
  - B5 (`6902197`, `7b65c41`, `a2f9cad`, `c822c2f`, `7595219`): Kiro CLI provider, prior-art relevance filter,
    changing seats at the approval gate, building a run cancelled before its build.
  - B6 (`f41b70f`): the `harnessify` CLI (`watch`, `status`, `resume`, `cancel`, `--notify`, seat summary) and the
    `harnessify` bin beside `osa`.
  - B7 (`52d0307`, `0ee1bdc`, `acdeca8`): capture commits stage only the turn's own changes, a turn cancelled after
    it committed keeps its commits, and the user-level defaults file (`~/.osa/config.json` or `OSA_USER_CONFIG`).
- New work done during the carry (Harnessify's own, not from OSA): the `premortem` role in the role table, the
  pre-mortem running inside OSA's measured after-phase step, the design check's exit codes moved to 29 and 30 (OSA
  uses 26 to 28), tests for the suite gate on pre-mortem fix phases, the power docs for the spec's risky assumptions,
  and the `formal.mode` switch reported when it comes from the user-level file.

## New work

Everything committed after `745da69` is new work for Harness Anything, apart from any import listed here. Add an
entry to this file whenever code or text is brought in from another project: what, from where, under which licence,
and which files.
