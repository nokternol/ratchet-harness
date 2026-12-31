---
status: accepted
date: 2026-12-31
overrides: ADR 19's notUsed as the way to switch off a check, and the fixed list of checks
rule: 'The harness ships no advice for a model and no guidance that leans to a language. A project names its own checks, protected files and limits in ratchet.json. A user puts advice for one model in their own model list. Guidance asks an agent to recall the best practice for the request and the codebase. Advice changes what a model is told, never what judges it.'
---

# 23. A project brings its own checks and advice

## The problem

The harness is for other people's projects, models and languages. But its list of checks was fixed. There was nowhere to put what a user learns about their own models. Its limits came from one person's trials. Its guidance showed TypeScript examples, and its test rules looked for `expect(...)`.

## The decision

- **`ratchet.json` holds data only,** so that it reads the same in any language. `ratchet.config.ts` stays for a whole pack.
- **A check is any program.** It passes by ending with 0. A pattern may pick the failures out of its output.
- **A project's own checks run once per try,** after the tests pass and before the slow checks.
- **Files a check rests on can be protected.** A plan that would write one is refused before any model is asked.
- **Advice is sent only when its check and words fit.** It belongs to the project, or to one model and no other.
- **The look back may propose advice.** The owner accepts it, or nothing changes.
- **Guidance names no language.** It asks for the practice that the best professionals would use for this request in this codebase, and shows the plan's form with blanks, not an example.

## What follows

- Good: what a user learns about a model stays with them, and the project's rules go to everyone.
- Bad: with commands alone, the harness knows only whether a whole test file passed, not each test.
- Bad: nothing proves that advice helps. ADR 4 asks for a replay, which is not built, so the owner is the judge.
- The default limits still come from the author's trials. A project can set its own.
