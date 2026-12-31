# What the harness needs from a plan

**Not in use.** This belonged to a slice that was [withdrawn](adr/0007-plans-are-made-by-rule-and-locked.md). No code reads it or enforces it.

`ratchet guide plan` prints this page, with the format of a slice. How to arrive at a plan is the planner's business. The harness refuses a plan that breaks a rule here.

## The plan holds

1. **The ask, word for word.**
2. **What is left out:** every part of the ask that no slice serves, and why.
3. **Each choice the owner could fairly have made otherwise, and would mind finding out later:** what was chosen, over what, and why.
4. **The slices.**

## Each slice

5. **Quotes the words of the ask it serves.**
6. **Is one behaviour** that someone outside the code would miss if it broke.
7. **Names the tests that judge it.** They are written already, and no slice may write to any test.
8. **Names the only files it may write.**
9. **Names the harm a mistake could do** if every check passed and undoing the slice did not repair it, or says there is none.

## How slices join

10. **Each slice names the slices it needs:** those without whose code it cannot be built or tested.
11. **No two slices need each other,** directly or through others.
12. **If two slices write the same file, one needs the other.**
13. **No order is given.** The harness works it out from the needs. When several are ready, it takes the first as written.

When a slice stops, the slices that need it stop too. The rest carry on.

## Once it is agreed

14. **The whole plan is locked, tests included.** If any of it differs, it does not run.
15. **A fault is raised as a change:** what is wrong, the evidence, and the smallest change that mends it. It does nothing until the owner agrees it.
