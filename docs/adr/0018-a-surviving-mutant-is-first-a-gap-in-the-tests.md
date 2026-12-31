---
status: accepted
date: 2026-12-31
rule: 'When mutants survive in risky work, the harness first adds tests for what the agreed words settle and the tests let through. Each new test quotes those words, and a judge that never sees the code agrees that they settle it. A new test that fails goes to the builder as a fault in the code. The pass mark stays, and no agreed test changes.'
---

# 18. A surviving mutant is first a gap in the tests

## The problem

The mutation check changes the code a little and sees whether a test notices. When none did, the harness told the builder to put it right. The builder may not change tests, so all it could do was take code away or bend it.

On two whole plans, both risky slices were stopped this way. Each used two models from two companies, seven and ten tries, and five minutes or more. Both models said that the tests were at fault. One rewrote sound code around `node:assert`.

## The decision

- When only the mutation check fails, the strongest model reads the agreed words, the code, the tests and the survivors. It proposes a test for everything that the words promise and the tests would not notice going wrong.
- Code drops any proposal that does not quote the slice's words exactly, or that does not hold one assertion.
- A second call sees the words and the proposals, but never the code. Only the tests that it says the words settle go on. Without this, a fault in the code could be taken for what is right.
- The cheapest model that may do T2 work writes them to a new file, such as `tests/history.gaps.spec.ts`. The file is kept only when every assertion is there word for word, and it passes the type check and lint.
- The check runs again, up to three rounds for one slice. A new test that fails shows a fault in the code, and the builder is told of it. If mutants still survive, the builder is told of them as before.
- The pass mark stays at 85. No survivor is waived because a model says it does not matter.
- `ratchet run` names each file it added. No later slice may change one, and a slice that is not built leaves none behind.

## What it gave

Both plans were built again with the first version. The two slices that had been stopped passed, and Sonnet built both with no stronger model.

Outside review then showed that a fault in the code could get through. So faults were planted in the two finished programs, each against the plan's words. Eight of them get past the plan's own tests and are stopped only by the mutation check. A ninth passes that check too, with or without this change. One run each:

| Version                               | Shown to the builder | Sent back as mutants only | Let through |
| --- | --- | --- | --- |
| First                                 | 0                    | 4                         | 4           |
| The second call, and failing tests kept | 4              | 0                         | 4           |
| Also looking for missing promises     | 5                    | 2                    | 1      |

Right code is still stopped at times. In the last version both programs without a planted fault passed at first. After small mends from a last review, the history program was tried twice more: once the mutation tool gave no report, and once no test was added and the builder was sent the mutants as before. A last whole build of that plan ended when the cloud allowances ran out. In no run did an added test fail on the right code.

## What follows

- **It can let a fault through that today's harness stops.** Today's harness stops these slices whatever the code is like, right or wrong. Added tests lift the score, so a fault that nobody wrote a test for can then pass.
- The evidence is small: two similar programs, one run for each fault, and the last version was made after seeing where the one before it failed.
- The owner approved the plan, not these tests. A model still decides that the words mean what the test says.
- A wrong new test would send the builder after a fault that is not there. The slice then stops, or the test is found to be at fault.
- Survivors that the plan's words do not settle stay as they are. Many of them mean that the plan left something out.
