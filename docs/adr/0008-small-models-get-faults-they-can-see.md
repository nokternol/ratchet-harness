---
status: accepted
date: 2026-12-30
rule: 'Give a small model a job only when everything needed to find the fault is in front of it: the test, the code and the failure. When the cause can lie in timing, another process or the machine, start with a stronger model.'
---

# 8. A small model gets only faults it can see

## The problem

The small model on trial was a local 9B. It was given jobs such as "stop a tool when the harness is stopped", and gave up. A test that times out says only that nothing happened in time. The cause could be the code, a process, a socket or the machine, and none of that is in the message. More tries and better wording do not supply it.

## The decision

What a small model can mend has one thing in common:

> Everything needed to find the fault is in front of it: the test, the code, and a failure that shows what came back and what should have.

1. **When the plan is graded.** A slice with `touches_external_io` is `T2_INTEGRATION`, as now. The small model starts only `T1_MECHANICAL` slices.
2. **While a slice is built.** When a small model's try ends in a time-out, the slice moves to a stronger model at once. The time-out does not count as a try to learn from, and no hint is written for it.
3. **What the small model is told is made by script:** which file, imports that work, what the older tests hold it to, and the failure. If that is not enough, the slice moves up. No stronger model is paid to write hints for it, unless a test of that idea shows that it pays.

This does not change [ADR 5](0005-only-the-harness-runs-gates.md). There, a gate that runs out of time is run once more, then stops the slice as a broken tool. Here, one test inside a finished run has timed out.

## What follows

- Good: no tries are spent on faults the model cannot see.
- Bad: dearer models start more slices.
- Not settled: whether scripted guidance is enough for the slices that stay. It is being measured.
