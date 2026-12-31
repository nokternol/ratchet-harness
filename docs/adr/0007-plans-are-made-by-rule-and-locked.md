---
status: withdrawn
date: 2026-12-30
rule: 'None. This was withdrawn before anything was built. The spec stands: a finished plan is compiled and approved as it says, without the audit that ADR 21 took out.'
---

# 7. Plans are made by rule, and locked

**Withdrawn on 30 December 2026.** The owner had not asked for this slice, and it was put ahead of the slices they had planned. Nothing below is in force.

## The problem

The owner spends a long time on a plan. Agents then treat it as a draft: they make things up as they go, and edit all of it. The harness guides the model that builds a slice, but has no rules for the one that plans, and no answer to "the plan needs to change" but to edit it.

It happened here too. In one day the planning model added a field to the plan's format and took it out again, with no one asking for either.

The need is the owner's. The means below were chosen while planning.

## The decision

One short guide, [planning-guide.md](../planning-guide.md), says what the harness needs from a plan, and nothing else. A rule belongs there only if the harness checks it, has it audited, or acts on it. How to think a plan through belongs to the planner. Asking is not enough, so each rule is held by something:

| Rule in the guide | What holds it |
| --- | --- |
| The ask stays as it is | It is saved with the plan, and is part of what the owner agrees to |
| Each slice serves the ask | A new field, `serves`, holds quotes. The compiler refuses a slice with none, or with words that are not in the ask |
| All of the ask is accounted for | What is left out is listed for the owner. The audit looks for what is missing from the list |
| Real choices go to the owner | The audit. It is a judgement, so a second model makes it |
| One behaviour in each slice | The compiler checks that it has a test. The audit judges its size |
| Tests come first | The compiler refuses a slice whose test file does not exist |
| Needs are real, and named | The compiler refuses a need that is not a slice, slices that need each other, and two slices that write the same file when neither needs the other. The audit questions a need that looks like tidiness |
| The harness sets the order | The compiler works it out from the needs, the first as written when several are ready |
| Nothing changes once agreed | One fingerprint covers the ask, the slices, their order and the tests. If any of it differs, the plan does not run |
| No builder edits the plan | The ask, the plan and every test are outside what a builder can write |
| Only the owner agrees a change | A change is a separate file with its fault, evidence and difference. It does nothing until agreed |

### Who does what

The owner's planning skill makes the plan: it talks to the owner, thinks and writes. The harness owns the rules for what it accepts, and calls no model to plan.

| Command | What it does |
| --- | --- |
| `ratchet guide plan` | Prints the guide, then the format of a slice, made from the same schema that checks it |
| `ratchet plan check <folder>` | Checks a draft by every rule that needs no model, and lists all its faults at once |
| `ratchet plan change <plan> <file>` | Records a change to an agreed plan, for the owner to agree or refuse |

The skill holds none of these rules, only the instruction to ask for them. A copy would go out of date.

While a change waits for the owner, its slice and those that need it stop. The others carry on.

## What follows

- Good: drift is refused by code, and does not rely on an agent's good behaviour.
- Good: the owner reads a difference, not a plan, when something changes.
- Good: any agent that can run a command can plan, not only Claude Code.
- Bad: a small slip in an agreed test also needs the owner. That is the price of a lock that means something.
- Limit: an agent working outside the harness can still edit the files. The harness then refuses to run the plan, so the edit is seen, not prevented.
