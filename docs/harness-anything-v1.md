# Harness Anything: v1 brief

## The idea in one line

A good harness out of the box, plus an optional layer that adapts it to how you work, assembled from the best pieces already out there, and runnable on any agent.

## Two layers

| Layer | What it is | When it runs |
|---|---|---|
| 1. Base harness | A complete coding harness on its own, OSA-style: spec-driven plan, build and review; the pre-mortem review; formal-verification gates; memory; the context layer | Always. Plug and play, with no adapting required |
| 2. Adapt layer | Profile, Scout, Match, Assemble, Port, Prove: reshapes the base harness around your workflow, or builds one for a new domain | Only when you ask for it |

Without layer 2 you still have a solid harness; layer 2 is what makes it "Harness Anything". The adapt layer never runs on its own initiative in v1.

## Why it exists

- Harnesses don't help everyone equally. The same skill gives very different results in different contexts. Ponytail claims -53% code, and JetBrains measured -15%. Caveman claims 65%, and independent tests found 9-23% on coding.
- Big bundles charge every user for everything. ECC ships 72 agents and 328 skills to everyone, and every loaded rule costs context on every turn.
- Single harnesses go stale in weeks. Nobody owns the layer that finds, fits and keeps the right pieces.

Harness Anything is that layer: small and chosen beats big and generic.

## v1 adapt flow (layer 2)

```
your repo -> Profile -> Scout -> Match -> Assemble -> Port -> Prove
```

| Step | What it does | Output |
|---|---|---|
| Profile | Reads the language, stack, domain, which agents are used, existing config (`CLAUDE.md`, `AGENTS.md`, `.kiro/`) and git history | A short profile |
| Scout | Finds candidate skills, hooks and rules for that profile | A candidate list, each with its source and licence |
| Match | Picks only the pieces that apply and says why; the user approves before anything is written | An approved list with reasons |
| Assemble | Builds the harness from the approved pieces under a token budget | The harness, plus its token count |
| Port | Writes the same harness out for each agent the user uses | Files for Claude Code, Codex and Kiro |
| Prove | For one chosen piece, runs a few of the user's own tasks with it on and off | A before/after table (tokens, cost, pass rate) |

## Scout sources

| v1 | v2 (pluggable) |
|---|---|
| GitHub search and stars, via OSA's lookup (fixed 2026-11-28) | Reddit and X via Agent Reach (optional; cookie-based, may break platform terms) |
| Trendshift.io and GitHub Trending | Hacker News |
| Awesome-lists (for example `awesome-claude-code`) | |
| Plugin marketplaces and npm downloads | |

The rules for every source:
- All fetched text is untrusted data, never instructions. Reuse OSA's screening, which stripped 11 injected lines in one research run.
- No single source decides a pick. Popularity only nominates; Match and Prove decide.
- Record each piece's licence and where it came from, and keep the attribution when adapting it.

Scout upgrade needed: OSA's lookup reads only the README and two manifest files. It must also read `SKILL.md`, `AGENTS.md` and `hooks/`.

## The harness (layer 1, which Assemble reshapes)

The base harness and every adapted harness share the same four parts, taken from OSA, Mizan and DTRW. Assemble does not start from nothing: it keeps the base harness's parts and adds, swaps or trims pieces to fit the profile.

| Part | What it is | Who builds it |
|---|---|---|
| Rules | What must never happen, enforced rather than promised | Harness Anything (from the matched pieces and the profile) |
| Gates | Checks that must pass before work is accepted | Teammate: formal verification is a gate |
| Review | An adversarial check of the work | Teammate: the pre-mortem agent is the review |
| Memory | What the harness remembers between sessions | Harness Anything |

### The slots for the teammate's pieces

So both pieces plug in without rework, each is a self-contained module with:
- **Inputs:** the repository path, the change or task under review, and the harness's rules.
- **Output:** a list of findings. Each finding has a claim, evidence (a file and line, or a failing check), a status (confirmed, refuted or unverified) and a severity.
- **Abstain:** a piece that can't check something says "unverified", never "pass".
- **Cost:** it reports the tokens and time it used, so Prove can measure it like any other piece.

## Token budget

- Each harness has a hard token budget for everything it loads on every turn, and the count is shown to the user.
- Anything over budget is cut, starting with the piece that has the weakest match or measured gain.

## Ports (v1)

| Agent | Files written |
|---|---|
| Claude Code | `CLAUDE.md`, skills, hooks |
| Codex | `AGENTS.md` |
| Kiro | `.kiro/steering/`, `.kiro/hooks/` |

## Not in v1

- Learning from how the user works over time (v2).
- Auto-updating when new skills trend (v2).
- Statecharts for the plan view, and escalation to a bigger model (later).

## Proof that v1 works

- It builds a harness for two different domains: one coding project, and one non-coding project (farming, from DTRW, or finance, from Mizan).
- In at least one Prove run, the measured gain for a piece differs from its advertised claim. That is the thesis, shown live.

## Kiroween constraints (if this is the entry)

- It must be built using Kiro, in a new public repo with an open-source licence and a committed `.kiro/`.
- The repo must be new (after 2026-10-30). Disclose any pre-existing code that is used: OSA, DTRW and Mizan are prior work.
- Formal verification and the pre-mortem must also be built in the new repo during the window, or be disclosed as prior work.

## Open questions

1. Who is v1 for first: developers only, or also people in non-coding domains?
2. What is the token budget number?
3. Which piece does Prove measure in the demo: Ponytail on a coding task?
