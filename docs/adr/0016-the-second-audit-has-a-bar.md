---
status: withdrawn
date: 2026-12-31
overrides: The passing rule in the auditor's prompt under .spec, from the second audit on. The first audit is unchanged.
rule: 'None. The owner withdrew this, and the audits it was for were taken out. See ADR 21.'
---

# 16. The second audit has a bar

**Withdrawn on 31 December 2026.** The owner's reason: a fresh checker has none of the author's care for scope, so it brings in extra scope as a fault, and nobody checks that the fault serves the plan. There is no proof that it caught anything planning or a review would have missed. Clear guidance for the writer takes its place ([ADR 21](0021-one-writer-decides-what-reaches-the-owner.md)). Nothing below is in force.

## The problem

The spec passes a receipt only when nothing in the plan could surprise the owner. A strong auditor always finds one more surprise. On one sample request, three plans made in different ways each used up all three retries, so no receipt ever reached the owner. The faults were new each time, not old ones left unmended.

## The decision

Keep the first audit as the spec has it. From the second on, tell the auditor every fault found so far. It must fail the receipt for any that is still hidden, with no exceptions. Only something new has to meet the bar.

Two outside reviews attacked an earlier form of this rule, which let the auditor excuse a known fault that the owner "would not have minded". That was taken out, and the first two rows below were measured again.

## What was measured

One sample request, three plans, `gpt-6.3-astra` as auditor.

| Test | As in the spec | With this rule |
| --- | --- | --- |
| Plans whose receipt passed within three retries | 0 of 3 | 3 of 3: two on the second audit, one on the fourth and last |
| A decision reported once and still hidden is failed | not measured | 12 of 12 |
| An important line taken out, never reported before, is caught | 10 of 12 | 9 of 12 failed |

The last row compares a first audit under the spec's rule with a second audit under this one. In the second, any failure was counted, and the reasons were read by hand.

## What follows

- A line that a rewrite drops may get past the second audit, about as often as one gets past the first.
- This is one request and one auditor. Look again at the rule if an owner is surprised by something a receipt left out.
