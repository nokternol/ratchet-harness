---
status: accepted
date: 2026-12-30
rule: 'Only the harness runs gates: one run at a time on the machine, and never twice on the same code. No model is given a way to run one. A result that load could have caused is never sent to a model as a failure.'
---

# 5. Only the harness runs gates

## The problem

An agent that can run the checks runs them too often, and several at once. The machine runs short, tests time out, and the agent then chases "flaky" tests that were never at fault. Time and tokens go on a fault the checking itself caused.

The need is the owner's. The means below were chosen while planning.

## The decision

- **No model can run a gate.** Models can read, write and finish. None gets a shell. The harness runs the gates when a model hands in its work.
- **One run at a time on the machine.** A lock covers every project. A second run waits for the first. The lock of a run that has died is taken over.
- **Never twice on the same code.** A result is saved under a fingerprint of all that decides it: every file git does not ignore, the lockfile among them, and the check's settings. The same fingerprint gives the saved result at once.
- **Stopping the harness stops its tools.** Each tool runs in its own process group, so Ctrl-C does not reach it. The harness must stop the group itself when it is stopped, or the tool keeps using the machine.
- **A result is not saved if the files changed during the run,** as lint may tidy them.
- **A broken tool's result is not saved,** as it says nothing about the code.
- **A time-out is not a failure.** The gate is run once more. If it times out again, the slice stops as a broken tool, and no model is asked to mend it.
- **A single test that runs out of time is also run once more.** If it does so again, now with the machine to itself, the code is the likely cause, and the model hears of it.
- **A test that changes its answer on the same code is named as unreliable,** and goes to the owner. It is never sent to the model.
- **Agents outside the harness use the same way in:** `ratchet check`. It takes the same lock and gives the same saved results.

- **A build remembers what passed.** The last check of a slice runs every earlier slice's tests too. So one key, renewed as each slice passes, covers them all. It holds the approved plan as well, and leaves out the tests of slices that are not built, as those come and go. A slice is carried forward only if the later check ran every whole-project check that it asks for.
- **With no such pass, what looks built is checked together.** Those that a failure names are left out, up to three times. Then each is checked alone, as before.

## What follows

- Good: a failure a model sees was caused by its code.
- Good: asking again costs nothing, so asking too often does no harm.
- Bad: slices that could be built side by side wait for each other's gates. Fast, narrow gates (ADR 2) keep that short.
- Bad: something that decides a result but is left out of the fingerprint would give a stale answer. The last check before a slice passes therefore always runs.
- Bad: the lock uses a feature of Linux. Another system needs its own.

## Rejected

- **Telling agents not to run the checks.** They do it anyway.
- **Longer time limits.** They hide the overload and slow every real hang.
