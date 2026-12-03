# Harness Anything conventions

- The one-shot flow is `osa_plan`, then `osa_spec`, then `osa_build`. Never call `osa_build` straight after `osa_plan`; the server requires a spec and rejects a plan hash in place of `spec_sha256`.
- `osa_plan` returns `plan_sha256`. `osa_spec` takes that hash and `decision: "go"` or `"cancel"`. `osa_build` takes the `spec_sha256` reported by `osa_status` and `decision: "lock"` or `"cancel"`.
- Get an explicit yes twice: once for the plan before `osa_spec`, and once for the spec TL;DR before `osa_build`. Show risky assumptions first, including the spec's own (`spec_risky_assumptions`). Never set `accept_risky_assumptions` yourself.
- Success is only what `osa_status` reports. A failed check stays failed. Do not edit run records under `.osa/` or `runs/`.
- Never put secrets in prompts, memory, or commits. This power never merges, force-pushes, or publishes.
