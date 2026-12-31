---
status: accepted
date: 2026-12-30
overrides: the SARIF and JUnit XML readers in .spec/architectural_decisions.md (Gate Parsing) and .spec/vertical_build_slices.md (Slice 2)
rule: 'Give every tool the slice''s list of changed files, and use the tool''s own change tracking and cache. Never build our own. Let a tool mend what it safely can before a model is asked. Give the model only what it needs to mend one failing stage.'
---

# 2. Use each tool's own interface, scoped to the edit

## The original ask

The core has two generic readers, SARIF and JUnit XML, so that most languages need only a thin adapter.

## The problem

- Both are exchange formats, made for build servers. They carry what every tool shares, and drop what is special to one.
- What they drop is what a cheap model needs: Vitest's expected and received values, and Biome's suggested fix.
- They start each tool cold and check everything, however small the edit.

## The decision

The tools named here are the defaults of the built-in TypeScript pack. A project can replace any of them, or the whole pack. The harness itself names none.

**Take results from the tool itself**

| Stage    | Source                                                                |
| -------- | --------------------------------------------------------------------- |
| Build    | `tsc --incremental --pretty false`: one fixed line for each error |
| Lint     | Biome, written in Rust: its own JSON                                   |
| Test     | A small Vitest reporter that prints JSON                               |
| Mutation | Stryker's JSON                                                         |

`FailureItem` is what all languages share, not a file format.

**Hand each tool the changed files, and let it work out the rest**

The harness makes every write for a slice, so it already holds the exact list. No git command is needed to find it.

| Stage    | While retrying                                       | Once, before the slice passes |
| -------- | ---------------------------------------------------- | ----------------------------- |
| Build    | `tsc --incremental`: rechecks what the edit affects  | The same                      |
| Lint     | `biome check --write <changed files>`                | `biome check`                 |
| Test     | `vitest related <changed files> <the slice's tests>` | `vitest run`                  |
| Mutation | Not run                                              | `stryker run --incremental --mutate <changed lines>` |

Tests of slices not built yet are left out of each test run.

**Spend no tokens on what a tool can do.** Biome makes its own safe fixes and formats the slice's files before anything is reported.

**Send only what mends the failure:** one stage, each failure's place, message, source line, and suggested fix or comparison. Never a log.

## What was measured, 30 December 2026, on this repo

An edit was made that breaks two other files.

| Check                                    | Time             | Found both errors |
| ---------------------------------------- | ---------------- | ----------------- |
| `tsc`                                    | 432 ms           | not tried         |
| `tsc --incremental`, after the edit      | 434 ms           | yes               |
| `tsc --incremental`, run again           | 336 ms           | yes               |
| Compiler kept open, not told to reload   | 2 ms             | **no**            |
| `vitest related`, one small file         | 858 ms, 6 files  |                   |
| `vitest run`                             | 1625 ms, 21 files |                  |

This repo is small, so starting each tool is most of the time. The saving should grow with the project.

`vitest related` exits as a success when it finds no tests, unless told `--passWithNoTests=false`. The harness always sets that, and also checks that each of the slice's own tests is in the report.

## What follows

- Good: no new package, no cache of our own, and fewer tokens in each retry.
- Good: `related` also runs older tests that import a changed file, so most breakages show during a retry.
- Good: any project whose TypeScript has `--incremental` with `--noEmit` will do. It need not be TypeScript 7.
- Bad: Biome calls its JSON experimental. Every result is checked against a schema, so a changed format stops the run as a broken tool. It cannot pass by mistake.
- Bad: `related` follows imports only. A test that reads a file by path is missed, so the last check runs every test.
- Bad: each language pack writes its own small readers.

## Rejected

- **JUnit XML.** Node has no reader for it, and tools differ in how they fill it.
- **SARIF.** It is stable and shared, but leaves out Biome's suggested fixes.
- **Checking only the edited file's types.** It misses the callers the edit broke.
- **Keeping a compiler open.** It saves about a third of a second here, and can wrongly report success.
