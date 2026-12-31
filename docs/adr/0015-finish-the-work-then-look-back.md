---
status: accepted
date: 2026-12-31
overrides: ADR 11, where a slice stopped when tries or mends ran out, and the matching stops in ADR 4 and ADR 10
rule: 'When a model is stuck and no known cause bars the work, a stronger model finishes it. Every such hand-over is looked back on before the run ends, to find what the harness itself did wrong.'
---

# 15. Finish the work, then look back

## The problem

ADR 11 stopped a slice when a model ran out of tries, so that a stronger model could not hide a fault in the harness. In a real run on 31 December 2026 that built nothing: the home model used its three tries on the first slice, and the second slice needed the first. The owner was told only that the tries were used up.

Stopping and moving up are both unwanted. Of the two, the owner would rather have the work done, as long as the cause is looked for afterwards.

## The decision

### While a slice is built

| What happened | What the harness does |
| --- | --- |
| The model is stuck, and a mend is known | Mend what it was given, then let the same model try again |
| Tries or mends run out, or the cause cannot be found or mended | The next model carries on from the work so far |
| A test is wrong, or the work needs a protected file | Stop the slice, and ask the owner. No model may change these |
| The last model is stuck too | Stop the slice, and ask the owner |

### Before the run ends

The harness looks back at each slice that moved up or stopped:

1. It reads the log of that slice: what each model was sent, what came back, and what failed.
2. It checks for its own faults by rule first. A frontier model is asked only about what the rules cannot explain.
3. It tells the owner what it finds, and names the harness, the plan or the model as the cause.

The look back only reports. What it finds is a candidate for a lesson, and a lesson is still used only once a replay proves it ([ADR 4](0004-heal-while-running.md)).

## What follows

- Good: a plan is finished when any listed model can finish it.
- Good: a fault in the harness is still seen, with the evidence beside it.
- Bad: a fault in the harness costs a stronger model's price each time, until it is mended.
- Bad: each hand-over may add the cost of one more call, to look back.
