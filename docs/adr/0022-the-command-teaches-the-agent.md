---
status: accepted
date: 2026-12-31
overrides: The receipt in .spec and ADR 21, and approval as a command that lists the decisions afresh
rule: 'The command tells the agent its next step. What an agent finds outside it is only a pointer to run `ratchet`. The agent that made the plan brings the decisions, in the plan file. Only the owner''s click on the words in view agrees, and only the exact text they approved is cut and built.'
---

# 22. The command teaches the agent

## The problem

The route from an idea to built code lived in one person's skills. Another engineer had none of it, and a package installed the usual way crashed at once. A second model also listed the decisions afresh, knowing nothing of what was already discussed.

## What was tried

Fresh sessions of Claude, Codex and Antigravity, read-only, in a stranger's project, were asked for a feature or a spelling fix.

| Way in | A feature | A spelling fix |
| --- | --- | --- |
| Nothing | None went to the harness | Not tried |
| A line in `AGENTS.md` | All three did | None did |
| A skill file | All three did | None did |

Each was tried once or twice, so this shows that it works, not how often. In a later run Codex chose to read the code first. Told only its name, one agent guessed `ratchet init`.

## The decision

- **The skill file wins,** as it leaves the project's own notes alone and gives people `/ratchet` to type. It says to run `ratchet`, and little else, so it cannot go out of date.
- **`ratchet next` works out the step from files,** so any session can carry on.
- **The agent that made the plan writes the decisions,** by the guidance in `src/planning/guidance.ts`. The receipt and its writer are gone.
- **A reply is owed an answer.** The agent cannot go on until it has given one. It must first look for what the reply breaks.
- **Changes are reviewed once,** with the code in view. In a trial, a reviewer without the code missed a clash that it found with it.
- **The window closes when the agent has its answer,** from the window or the chat, as there is nothing in it for the owner while the agent works. It opens again for the next question. Questions that follow at once share a window. It stays if the owner has typed words and not sent them. It has a process of its own, so a command that is stopped does not take it away. Each answer names the decision that was in view.

- **A plan can be mended after it was cut.** `ratchet next` sees that the file differs from what was approved, has the change reviewed, and asks the owner again. What was approved stands until then.
- **The agent writes a decision record after approval,** when a plan rests on a reason that a future maintainer could not work out from the code. Such a reason never goes in a code comment. The project's agent file, if it has one, is told where the records are. Left to itself, an agent thought of one 4 times out of 4 in a project that kept records, and once in 4 where none were kept. It also put the record in the plan, for a cheap model to write with no test to judge it.
- **Agreement holds only for the exact version shown.** The owner's words are always passed on, even if the plan has changed since.

## What follows

- Good: the owner's answers and the plan are never two separate lists.
- Bad: a choice that the agent does not raise is shown only in the plan itself, on the last screen.
- Bad: Claude Code comes first. Others can use the same file, but only their first step was tested.
- A slice may write only files that the plan names. Another cut is asked for when one does.
