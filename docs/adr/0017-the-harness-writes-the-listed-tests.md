---
status: accepted
date: 2026-12-31
rule: 'A plan may list its tests instead of bringing the files. Each entry gives its assertion as code. A cheap model writes the file, and code checks it against the entries before it may judge anything. A model that builds a slice still never changes its test.'
---

# 17. The harness writes the listed tests

## The problem

A slice is judged by its test files, and nothing in the harness wrote them. Somebody had to, by hand, between approving a plan and running it.

A cheap model cannot be trusted to do it unchecked. When cheap models wrote five test files for this very step, three had wrong expectations, and a wrong test locks wrong code in.

## The decision

- The plan lists each test under its file: a name, what it is given, and its one assertion as code. It says which source files the test judges, and gives their contracts.
- `ratchet next` refuses a faulty list before any model is asked. It asks for another cut when a listed test has no slice.
- `ratchet run` has the cheapest model that may do T2 work write each file, just before its slice is built. When it cannot in three tries, the next model takes over.
- A written file is kept only when every assertion stands word for word under its own test's name, every given value is there, it uses the file it judges, it passes the type check and lint, and every test runs and fails with nothing built.
- The words that were approved are saved with the slices, so a later edit to the owner's file changes nothing.
- A plan that lists no tests works as before.

## What follows

- A test can still set up the wrong thing around a right assertion. Only the plan's review can catch that.
- A contract that changes a file which exists already gets no stand-in, so its tests may not pass the type check before the build. Write those by hand.
- Risky work is also checked by mutation. That check cannot judge a file that no test imports, such as a program that tests only start from outside. The slice stops and says so. What to do then is for the owner to decide.
