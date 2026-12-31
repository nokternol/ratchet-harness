---
status: accepted
date: 2026-12-31
rule: 'The words said while a plan is built all follow one pattern: work out what a top professional would do, their sources, their exact methods, documentation strategies and tools, and their proof, then rewrite the request and do it. They add only facts that a model could not know. Implementation gets tight guards, whichever model does it.'
---

# 27. Planning draws out, and building is guarded

## The problem

The words for planning had grown into steps and checklists. A strong model follows those, and stops at what we had thought of. The work of building needs the opposite: a model that wanders there does harm, however strong it is.

## The decision

- The line is between building a plan and implementing it. It is not between strong and cheap models.
- **Building a plan** means making it, attacking it, answering the owner, and picking a part up again later. All of these use the one pattern, `deeper` in `src/planning/guidance.ts`. Another company's model then attacks the plan, which hardens it.
- Each adds only what no model could know: who builds from the plan, what the owner has settled, and the form that code reads.
- **Implementation** means cutting the plan, writing its tests, its code and its documents. Every model gets the same guards there, the strongest included: the files it may write, the tests that judge it, and the checks it must pass.
- The words for putting a decision to the owner stay as the owner agreed them.

## What was turned down

- **Guards only for cheap models.** The strongest model builds the hardest parts, where a slip costs most.
- **More steps in the planning words.** Each one narrows what the model looks for.

## What follows

- A fault in a plan is mended by a fact that the model could not know, or by a better attack. It is never mended by a new step.
- A fault in building is mended by a guard, and code should hold it where it can.
