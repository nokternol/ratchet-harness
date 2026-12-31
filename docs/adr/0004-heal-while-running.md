---
status: accepted
date: 2026-12-30
overrides: Slice 5 and TriageVerdictSchema in .spec, which find a cause but keep no lesson, and have no cause for unclear instructions
rule: 'Treat a stalled model as a fault in what it was given. Find the cause and mend it during the run, before a dearer model is paid. Keep a mend as a lesson only when a replay proves it. A mend may change what a model is told, never what judges it.'
---

# 4. Heal while running, and keep what was learned

## The problem

The harness this one replaces says a job was framed wrongly, then moves to a dearer model. Someone must later run a replay, work out why, and change the plan or the harness. The same fault costs money again until they do.

## The evidence: slice 2, 30 December 2026

A small local model started 13 jobs and gave up on 5. Its saved attempts show why:

| Job                                   | What happened                                                                                         | Where the fault was            |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------ |
| A slice's test that did not run       | The rule to follow was in the first message, and missing from both retries. It guessed                  | The retry message              |
| Hiding secrets from tools             | The same: "only PATH, HOME and CI" was missing from both retries                                       | The retry message              |
| What a model is shown of many failures | Each try mended one type error and met the next. Three in a row counted as no progress. One was left   | How progress is counted        |
| A report left by an earlier run       | It swapped between two wrong answers, each mending what the other broke                                | Two rules at once              |
| Errors in tests of later slices       | It dropped one rule while adding another. It was one condition short                                  | Two rules at once              |

Also, 14 of 15 first messages showed imports without `.js`, which this project's type check refuses.

So most of the money spent on dearer models here went on faults in the harness, not on hard work.

**Correction, later the same day.** The earlier harness does keep the how-to on a retry, but only when it is the first thing in the test file, above the imports. The slice 2 plan put it below them. For the first two jobs the fault was therefore in the plan. Nothing warned of it, so the case for checking what was sent against what the job holds stands.

## The decision

### 1. Mend during the run

When a model stalls, before any dearer model:

1. **Check by rule, with no model.** Compare what was sent with what the job holds, and each try with those before it. This finds instructions that went missing, answers that alternate, unchanged answers, and faults that differ each time, which is progress.
2. **Only if no rule fits, ask one read-only model.** It gets the job, the tries and the failures. It names one cause from a closed list.
3. **Mend what the model is given**, put its best work back, and let the same cheap model try again.
4. **Move up only when a mend has failed,** or when the cause is that the work is beyond the model.

The causes in the ask stay: missing context, scope too narrow, a wrong test, beyond the model. One is added: **unclear instructions**.

### 2. Keep what worked

- Every try is recorded as it happens: what was sent, what came back, and what failed.
- A mend that worked becomes a **candidate lesson**: the sign it answers, and the change to what a model is told.
- When a dearer model was needed, its answer is compared with the cheap model's best try to propose a lesson.
- A candidate is **proven** by replay, on a model that costs the user nothing, when they have one. The abandoned job must now pass more often, and jobs that passed before must still pass.
- Only a proven lesson is used in later jobs, and only where its sign appears. One that stops helping is dropped.

### 3. What healing may never touch

Tests, gates, thresholds, one-way doors, and which files a slice may write beyond what the ask allows. A cause that needs one of these stops the slice and goes to the owner.

## What follows

- Good: a fault is paid for once.
- Good: the lessons are evidence of which jobs a cheap model can do.
- Bad: replays take time on the user's own computer.
- Bad: lessons add words to each message. Each is sent only where its sign appears, and must earn its place.

## Rejected

- **Replay by hand afterwards.** It works, but only when someone remembers.
- **Let a model rewrite its own instructions freely.** It would drift, and could learn to weaken the checks.
