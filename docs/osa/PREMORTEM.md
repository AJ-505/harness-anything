# Pre-mortem agent (plug-in, off by default)

Set `"premortem": { "mode": "on" }` in `osa.config.json`.

## What it does

After each build phase that finishes, one agent imagines that the built system has failed and writes up to
`premortem.maxHypotheses` reasons why. It then tries to prove each reason against the committed code. It works in a
disposable `git clone` with a shell and no file-edit tool, so it cannot change the real repository.

- A hypothesis is **confirmed** only with a command and its failing output. A "confirmed" with no evidence is downgraded
  to unverified.
- A confirmed finding is closed only when a later pre-mortem runs its repro command again and shows passing output.

## How the rework works

The seats do not change. The implementers fix, the pre-mortem only proves.

- **After a phase that is not the last:** open findings go into the next phase's executor context, under "Confirmed
  pre-mortem findings: fix these first", with the repro and a regression test.
- **After the last phase:** if findings are open, OSA writes a fix phase spec (Part A fixes, Part B adds the regression
  tests), removes `BUILD_COMPLETE.md`, and runs one more phase with the same two executors and the reviewer. This
  happens at most `premortem.fixPhases` times. Findings still open after that are warnings in the run summary. The build
  never stops because of a finding.

Reports are in `runs/<run-id>/premortem/phase-<n>.md` and `.json`, and are committed.

## Configuration

| Key | Default | Meaning |
|---|---|---|
| `mode` | `"off"` | `"on"` runs the pre-mortem after each phase |
| `maxHypotheses` | `8` | Most hypotheses per phase (1 to 30) |
| `fixPhases` | `2` | Most extra fix phases after the last phase (0 to 4) |
| `timeoutMs` | `1800000` | Time limit for one pre-mortem call |
| `provider` | seat 0, else seat 1 | Who runs it; it must be able to run commands |

## Interrupted builds

A build that is interrupted during a fix phase carries on with that fix phase under `--resume-build`. The open findings
of the last finished phase are read back from its report, and the fix phases already used count against
`premortem.fixPhases`.
