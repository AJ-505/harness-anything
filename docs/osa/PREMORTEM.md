# Pre-mortem agent (on by default; set mode to "off" to disable)

To turn it off, set `"premortem": { "mode": "off" }` in `osa.config.json`.

## Beside the red-team, the suite gate and the role table (carried from OSA)

- The red-team agent (`agents.redTeam`, off by default) attacks the *spec* before approval and adds criteria. The
  pre-mortem attacks the *built code* after each phase and proves its findings with commands. They do not replace
  each other; both can be on.
- The per-phase test-suite gate runs inside each phase, before the phase is accepted. The pre-mortem runs after an
  accepted phase. A pre-mortem fix phase is a phase like any other: the gate checks it, and if its tests do not pass
  the build stops with exit code 26 (`TESTS_NOT_PASSED`) and no further fix phase is added. A final phase whose
  tests do not pass gets no fix phase.
- `roles.premortem` (`{ "provider": ..., "model": ... }`) pins who runs it, the same as `premortem.provider` and
  `premortem.model`; it does not switch the pre-mortem on or off. The role table at the start of a run shows the seat.

## What it does

After each build phase that finishes, one agent imagines that the built system has failed and writes up to
`premortem.maxHypotheses` reasons why. It then tries to prove each reason against the committed code. It works in a
disposable `git clone` whose `origin` remote is removed, with a shell (Claude Code or Codex CLI can run commands) and no
file-edit tool.

**The agent is not sandboxed, and OSA does not prevent it from changing the real repository.** The shell can reach any
path, including the real repository. OSA only *detects* a change. Before the call it records the real repository's HEAD
commit, its refs and its `git status --porcelain`; after the call it records them again. If anything differs, the
pre-mortem's verdict is discarded (it records no findings, and earlier findings stay open), a `premortem_repo_changed`
event names what changed, and a warning is printed. Detection comes after the change, not before it.

- A hypothesis is **confirmed** only with a command and its output. A "confirmed" with no evidence is downgraded to
  unverified.
- **Secret-looking evidence is withheld.** If the command or output of some evidence looks like a credential, both are
  replaced by `[withheld: looks like a secret]` everywhere they would be written: reports, the handoff, fix specs, events
  and warnings. A finding whose evidence is withheld cannot be closed.
- A confirmed finding is **closed** only when a later pre-mortem's recheck reports it `fixed` with the same repro
  command, exit code 0 and its output, **and** the project's `test` script passes at that commit. The test script runs in
  a fresh copy of the committed HEAD (not in the agent's copy), with a 10-minute limit of its own. If the project has no `package.json` with a `test` script,
  npm cannot be found, or the script needs dependencies that the fresh copy does not have (there is no `node_modules`
  in it), the finding stays open. OSA does not re-run the repro command itself: it relies on the exit code and output the
  agent reported.
- A pre-mortem call that times out is **not repeated**.
- **Failures of the pre-mortem itself are warnings.** A missing sandbox, a provider that fails or cannot be chosen, an
  unreadable reply, a report or commit that cannot be written: each becomes a warning in the run summary, the earlier
  findings stay open, and the build goes on. Nothing the pre-mortem does stops a build. A fix phase that fails stops the
  build, as any phase that fails does.

## How the rework works

The seats do not change. The implementers fix, the pre-mortem only proves.

- **After a phase that is not the last:** open findings go into the next phase's executor context, under "Confirmed
  pre-mortem findings: fix these first", with the repro and a regression test.
- **After the last phase:** if findings are open, OSA writes a fix phase spec (Part A fixes, Part B adds the regression
  tests), removes `BUILD_COMPLETE.md`, and runs one more phase with the same two executors and the reviewer. This
  happens at most `premortem.fixPhases` times. Findings still open after that are warnings in the run summary. The build
  never stops because of a finding.
- **Finding text is untrusted.** A finding's claim, command, output and regression test are the agent's account of code
  it read. They are quoted to the coding agents as untrusted data, and any line that reads as an instruction is removed
  first.

Reports are in `runs/<run-id>/premortem/phase-<n>.md` and `.json`, and are committed.

## Configuration

| Key | Default | Meaning |
|---|---|---|
| `mode` | `"on"` | `"on"` runs the pre-mortem after each phase; `"off"` disables it |
| `maxHypotheses` | `8` | Most hypotheses per phase (1 to 30) |
| `fixPhases` | `2` | Most extra fix phases after the last phase (0 to 4) |
| `timeoutMs` | `1800000` | Time limit for one pre-mortem call. A call that times out is not repeated. |
| `provider` | seat 1, else seat 0 | Who runs it; it must be able to run commands. If it cannot, the pre-mortem is skipped with a warning. |

## Interrupted builds

A build that is interrupted during a fix phase carries on with that fix phase under `--resume-build`. The open findings
of the last finished phase are read back from its report, and the fix phases already used count against
`premortem.fixPhases`. If that report is missing, unreadable or malformed, the pre-mortem refuses to run for the rest of
the resumed build and a warning says why. It does not assume that there are no findings.
