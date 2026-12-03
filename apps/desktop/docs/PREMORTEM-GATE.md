# Pre-mortem: the approval gate

Status: retrospective, as if six months after launch. Scope: Requirement 9, RUNE-PROPOSAL 7.3, `GateView`, `Assumption`, `ApproveRequest`.

## What happened

In March, run `run-9f21` shipped a cross-tenant data leak in a CSV export. A spec critic added a fourth risky assumption after the gate opened: the CSV would reuse a JSON permission check that redacts fields. A resume after sleep rebuilt the spec, but the page rendered the old `gate.json`. The hash shown and the hash sent differed, and the engine approved the new spec. The reviewer accepted three assumptions in six seconds with Accept all. The correction that would have scoped exports to the tenant lived only in renderer state; an event batch remounted the page and dropped it. Another window then changed the reviewer seat to the builder's model, but the page still said "different class". The build ran same-model and the leak reached production. Every test passed, because each compared the screen with itself.

## Failure modes, ranked by expected harm

| # | Failure | Cause | Early signal | Check that catches it | Two-hour fix |
|---|---|---|---|---|---|
| 1 | Unseen risky assumptions | `GateView` is built once from `gate.json`. Later `spec_assumption` events and critic merges are never unioned in. | `gate_ready.risky` is lower than plan plus spec counts. A user names an unseen assumption. | Fixture appends `spec_assumption` after `gate.json`. Gate must list it, tag it "added after gate opened", and block Approve. | Add `shared/gate.ts`: union plan and spec by stable id. `unresolved` derives from the union. Rebuild on `spec_assumption` or `spec_written`. |
| 2 | Stale gate after resume | `deriveStatus` treats any `gate.json` as `awaiting_approval`. Resume, `spec_fix` and `build_started` never invalidate it. | Run list shows "Needs you" for runs already building or done. Gate hash differs from `spec-gate.json`. | Sequence `gate.json`, `build_started`, resume. Status must never be `awaiting_approval`; the gate must show "superseded". | Gate counts only if no later `build_started` and the hash matches `spec-gate.json`. Otherwise show "gate superseded". |
| 3 | Spec hash mismatch | Hash is captured at render. The spec is rebuilt by resume or a spec fix. Approve sends the displayed hash while the engine validates a newer one. | `SPEC_HASH_MISMATCH` exit, or an immediate gate reload after approve. | Property: payload hash equals displayed hash equals `spec-gate.json`. Mutate the spec before approve; assert no `build_started`. | Re-fetch the gate in the approve handler. Compare all three hashes. Refuse and reload on mismatch. Disable Approve meanwhile. |
| 4 | Corrections lost | The draft lives in component state. Remount, reload or an event batch drops it. `corrected` is index only. | Fewer `assumption_corrected` events than corrections typed. Empty `corrected` in the payload. | Type a correction, force remount, reload, approve. Assert the `--correct <n>=<text>` argument and the matching event. | Persist drafts keyed by `runId + specSha256 + index`. Restore on mount. Clear only after `gate_decided`. |
| 5 | Seat change after approval | `osa.config.json` can change from another window or the CLI between render and build. The engine re-resolves seats while the page shows the old snapshot. | `seats_resolved.reseated` is true with no app action. Independence drops from "different class" to "same model". | Change `seatModels` between `getGate` and approve. Assert a refusal or visible diff plus re-confirm, and shown seats equal `seats_resolved`. | Snapshot config mtime and seats at render. Re-read and diff on approve. Map `SEATS_CHANGED_AT_GATE` to cancel-then-approve. |
| 6 | Rubber-stamping | Accept all and a reachable Approve turn review into two clicks. Reasons start collapsed. | Median gate dwell under 20 seconds. Accept all on most runs. | E2E: open the gate and use only Enter and Tab. Approve must stay disabled until each row is actioned. Record dwell locally, with no telemetry. | Remove Accept all. No default focus. Show reasons expanded. Add one summary line naming what the approval authorises. |

Not ranked: unclear reject path, since Reject is one command, and accessibility failure, since it should block launch. Checklist items 7 and 8 cover both.

## Gate acceptance checklist

Answer each with yes or no. Any "no" blocks release.

1. Can Approve be enabled with any risky assumption unresolved? (Must be no.)
2. Do the on-screen hash, the approve payload hash and `spec-gate.json` match? (Must be yes.)
3. Are assumptions added after the gate opened shown and blocking? (Must be yes.)
4. Does a typed correction survive reload and appear in `assumption_corrected`? (Must be yes.)
5. Is the gate non-actionable after `build_started`, resume or a spec fix? (Must be yes.)
6. Are the seats shown identical to those in `seats_resolved`? (Must be yes.)
7. Does Reject record a reason and leave the run resumable from its saved spec? (Must be yes.)
8. Is the gate keyboard operable, with no default focus on Approve, status by text and shape, and "Approval needed" announced as an alert? (Must be yes.)

## Property and invariant tests

Five pure-function tests in `gate.test.ts`, plus one Playwright pass.

| Invariant | Generator | Failure caught |
|---|---|---|
| Approve is enabled if and only if every risky assumption has an accept or a correction. | Arbitrary subsets of plan and spec assumptions, with duplicate and missing indices. | Ready with an unresolved row. Assumptions not in the union. |
| Hash shown equals hash sent equals hash the engine validates. | Arbitrary 64-hex hashes and gate revisions. | Mismatch, stale render, truncated hash display. |
| A correction survives a round trip: same index, byte-identical text. | Arbitrary Unicode, long and whitespace-only text. | Lost drafts, index collisions between plan and spec, silent trimming. |
| `awaiting_approval` implies the gate hash matches the spec and no later `build_started`. | Event sequences with gate, resume, spec fix and build in any order. | Stale gate after resume. |
| Seats at approval equal seats in the resulting `seats_resolved`. | Arbitrary before and after seat pairs, including same-model. | Silent reseat and lost independence. |
