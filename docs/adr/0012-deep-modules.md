---
status: accepted
date: 2026-12-30
rule: 'Build deep modules: each folder in src hides its files behind one small index.ts, and other modules import only that. A gate checks it, along with circular imports and cognitive complexity.'
---

# 12. Deep modules, held by a gate

## The problem

Nothing in the plan asked for deep modules, and the code showed it: 90 imports reached into another module's inner files. A model that changes one of those files must then know every place that uses it.

## The decision

- Each folder in `src` is a module. Its `index.ts` is the whole of what others may use.
- `dependency-cruiser` fails the check on an import that goes round an `index.ts`, and on a circular import. It takes under a second, and gives JSON.
- Biome fails the check on a function with a cognitive complexity over 15.
- Tests may import a module's inner files, as they are written with them.

This is how the harness's own code is held. The TypeScript pack holds the projects it builds in the same way, in its lint stage: by the complexity limit in their Biome settings, and by their own dependency-cruiser rules when they have any. A project's own import rules decide what a module is there.

## Still open

A gate for security analysis. The npm packages named `semgrep` and `opengrep` are not those tools, so neither may be installed from npm.
