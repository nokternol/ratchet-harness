---
status: accepted
date: 2026-12-30
overrides: additional_write_globs in the TriageVerdictSchema of .spec, which may hold any glob
rule: 'When a stuck slice is allowed to write more, it gains exact files only, never a pattern.'
---

# 10. A slice widens by exact files

## The problem

The spec stops a slice whose wider scope crosses a one-way door. An exact file can be checked against the doors and against every slice's tests. A pattern such as `src/**` cannot: it also covers files that do not exist yet.

## The decision

The field keeps its name and shape. The triage model is asked for exact files. A pattern is never granted, and if nothing else was offered, the slice stops and the owner is asked.

## What follows

- Good: what a slice may write never grows past what was checked.
- Bad: a slice that needs many files gets them only if each is named.
