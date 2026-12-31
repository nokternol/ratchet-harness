---
status: accepted
date: 2026-12-31
rule: 'No count of turns ends a try. A try ends when the model says so, when three turns in a row bring it nothing new, or when its time is up. Whatever it has written is then checked like any other work. A part that no model can finish is handed back with its last fault and its code, as something to investigate.'
---

# 30. A try ends when nothing new comes

## The problem

A model was stopped after 30 turns. It had written both files by turn 20, then read them again and again, and never said that it was done. Its work was thrown away with no check, and the log said that it did not pass the build. The work was right: it passed every test.

No reason for 30 was written down. In 70 tries, a pass took at most 5 turns, and the most that any other finished try took was 16. The owner asked what measured value the limit had, and said that without one there must be no new way to stall.

## What was turned down

- **A higher limit.** It counts turns, not circles, so a model in a circle only goes round for longer.
- **Telling the model how many turns are left.** The owner's reason: a strong model might then hand in its best guess, but a small one would most likely just hit the limit.
- **No limit at all.** A model that never ends would hold up the build.

## The decision

- **A turn brings nothing new** when the same step gets the same answer as last time, or when it cannot be read. Three in a row end the try.
- **A try also has a time,** for a model that does something different for ever. It is looked at between turns.
- **The checks judge what was written,** not whether the model said that it was done.
- **A check that runs out of time is not the model's fault** when the code has passed its tests. The part stops, and is not run again for the same wait.
- **A part that stops is handed back.** The end of the run gives its reason, its last fault, where its code is kept, and what waits for it.
- **What a build says is made to be read at a glance:** the place, the model, the try, the time, how many faults, the first of them, and the totals.

## What follows

- Good: replayed on the 70 tries, it ends only the one that went in circles.
- Bad: work that is half done is checked too, which takes a check to find out.
- Bad: the time for a try is a guess. [What decides how long a build takes](../throughput.md) lists every such limit.
