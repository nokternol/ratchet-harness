---
status: accepted
date: 2026-12-30
rule: 'A model is told to make the test pass, or to fix the failure, and is shown the code it can use. Never tell it how. If it needs to know more, the test, a name, a type or the size of the slice is wrong: mend that.'
---

# 6. The tests are the instructions

## The problem

The jobs for slices 1 and 2 carried extra instructions, as comments in their tests. Looked at again, they were of four kinds:

| Kind | Where it belongs |
| --- | --- |
| What the test already shows: fields, order, wording of errors | Nowhere. The failure says it |
| Which of our functions to use | The code the model is shown |
| How to write it, step by step | Nowhere. That is the cheap model's work, and planning it pays the dear model to do it |
| A rule that no test checks | A test, or it is not a rule |

The last kind is the harmful one. If a model ignored it, every check still passed.

## The decision

- The harness sends the goal, the test or the failure, and the code that may be used. It has no field for how to build a slice.
- A comment in source code is never used to instruct a model.
- When a model stalls, mend what is wrong with the test, the names, the types, the code shown or the size of the slice.
- A proven lesson (ADR 4) may add to a message only what holds for many slices, such as a project's import style. It is never the answer to one slice.

## What follows

- Good: a rule is either checked or not claimed.
- Good: planning costs less.
- Bad: a rule left out of the tests is now simply missed. See the first result below.

## First result, 30 December 2026

The gate keeper's 15 jobs were built with nothing but their tests.

| | Slice 2, with instructions | Gate keeper, without |
| --- | --- | --- |
| Jobs the small local model started | 13 | 8 |
| Jobs it gave up on | 5 | 4 |
| Jobs that needed a mended test | 0 | 1 |

Every job was built. The numbers are too small to say that one way stalls less.

Reading the code then found faults in 8 of its files that passed every test. Two examples: a run waiting for the lock asked for it without pause, and stopping the harness failed if its tool had already died. Each was something the instructions would have said and the tests did not. They became 13 more tests, not instructions.

So reading the built code against the rules is still needed, and what it finds goes into the tests.
