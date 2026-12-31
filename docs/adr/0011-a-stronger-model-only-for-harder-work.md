---
status: superseded by ADR 15
date: 2026-12-30
overrides: ADR 4 step 4 and ADR 9 routing step 2, where a model that ran out of tries or mends was followed by a stronger one
rule: 'Never answer a failure of the harness with a stronger model. Move up only when the diagnosis is that everything needed was given and the work itself is beyond the model. When tries or mends run out, stop and ask the owner.'
---

# 11. A stronger model only for harder work

## The problem

Our code moved to a stronger model whenever tries or mends ran out. That can hide a fault in what the harness gave the model: the stronger model guesses its way past it, at a cost, and the same fault is met again in the next slice.

## The decision

| What happened | What the harness does |
| --- | --- |
| The model is stuck | Mend what it was given, then let the same model try again |
| The diagnosis is that the work is beyond it | Move up one model |
| Tries or mends have run out | Stop the slice, and ask the owner |
| The mend asked for cannot be made | Stop the slice, and ask the owner |

A slice that is stopped has its files put back, and names why. Slices that do not need it carry on.

A test that runs out of time still moves a small model's work up at once ([ADR 8](0008-small-models-get-faults-they-can-see.md)). A small model cannot see that fault, whatever it is given.

This is also what the later files in `.spec/harness-bootstrap` do.

## What follows

- Good: a fault in the harness is seen, and mended once.
- Bad: more slices stop and wait for the owner, until the harness gives models what they need.
