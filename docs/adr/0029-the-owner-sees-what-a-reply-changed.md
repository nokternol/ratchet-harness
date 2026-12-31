---
status: accepted
date: 2026-12-31
overrides: ADR 22's window that closed after each answer, and its one review of the changes after all is agreed
rule: 'After a reply changes the plan, the owner sees what is gone, new and altered before they are asked anything more. Code works that out by comparing the headlines of the plan with what the owner last saw. No reason that an agent gives ever hides a line. A reason that code cannot check counts as a guess.'
---

# 29. The owner sees what a reply changed

## The problem

An owner replied to a question about tax. The agent changed the plan and also dropped refunds, which had a headline and a test of their own. The owner saw only the agent's account of the change, which did not say so. The other model found it five replies later. The owner's words: "A correction can over or under adjust the plan silently dramatically adjusting what was accepted."

## What was tried

Each way was run on the real versions of that plan, and three fresh planners were given the same reply.

| Way | What happened |
| --- | --- |
| Compare the headlines | Showed the loss, but among 19 lines, as every headline had been reworded |
| Match headlines that look alike | Called a total for each currency and a refusal to add them the same thing |
| Give a reason for each, and show only the guesses | A real quote used as a false reason would hide a loss |
| Keep headlines word for word, always show changes, mark guesses | Showed a loss that was planted with a false reason |

Two planners that were told to keep headlines word for word did so. So did one that was not told, although the agent in the real session had reworded them all.

## The decision

- **The heading of each test is a headline,** and `Because` says whose word it rests on. A quote must be in what the owner said, and a file must exist. Nothing is refused for a bad reason, as that would only teach an agent to find one that passes.
- **The comparison is with what the owner last had in view,** not with the last edit, so nothing is missed between two of them.
- **The changes have a screen of their own while questions are left.** With none left, they go on the last question, so that there is one click and not two.
- **The other model checks each change first.** It is also given the comparison, and told that what nobody asked for is a fault, in the plan or in its own findings.
- **The window stays open and says what is going on.** For one version it closed after each answer. The owner then had nothing to show that their reply was being worked on.
- **An agreement covers the lines it showed,** by their text and not their numbers.

## What follows

- Good: a plan of about 2,600 words is read as about 130.
- Bad: some of a plan has no headline. Those lines are counted, and marked in a tab.
- Bad: a true quote can still be a false reason. Only the owner and the other model can tell.
- Bad: each reply that changes the plan costs one more call to the other model.
- The window cannot tell that an agent has stopped. It says what to do if nothing happens.
