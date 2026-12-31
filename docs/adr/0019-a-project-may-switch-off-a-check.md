---
status: accepted
date: 2026-12-31
rule: 'The checks are the project\'s choice. ratchet.json may replace a check, add one, or switch one off (ADR 23). The run\'s report names each check that was left out, and the tests can never be switched off.'
---

# 19. A project may switch off a check

## The problem

`ratchet.config.ts` could already replace a check or bring a whole pack for another language. It could not do without one. Risky work always asks for the mutation check, so a Go, Rust or Python project with no tool for it could not build a risky slice at all.

The same check cannot judge a program that tests only start from outside, which ended both trial plans of 31 December.

## The decision

The owner turned down refusing such plans. A project's pack may instead list the checks it does without:

```ts
export default (setup) => ({ ...typescriptPack(setup), notUsed: ["mutation"] });
```

- A slice that asks for one is built without it, and the end of the run says which check was left out of which slices.
- The tests cannot be switched off. A slice with no test to judge it would pass with nothing built.
- A pack that lacks a check and does not list it is still refused, as that may be a mistake.
- `ratchet.config.ts` is off limits to every model, so only the owner can switch a check off.

This is for a whole project. A project where only some files need another tool can wrap that one check in its own.
