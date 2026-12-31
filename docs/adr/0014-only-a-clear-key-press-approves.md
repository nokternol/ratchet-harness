---
status: accepted
date: 2026-12-31
overrides: The spec's slice 7, where any press of a, f, ? or o acts at once, and nothing says who answers a question
rule: 'Approval is one deliberate act by the owner on one decision in view. Anything else, such as silence, a closed window, a stray key or a model''s answer, never approves.'
---

# 14. Only a clear key press approves

## The problem

The spec gives the decision window four keys: approve, other option, ask, open the editor. It leaves two things open.

- A window can open while the owner types in another program. The next "a" would approve a decision they have not seen.
- "Ask" sends a question, but nothing says who answers it.

## The decision

| Matter | What the window does |
| --- | --- |
| Approving | Only the Agree button does it. No letter key does: a reply typed before its box is open would approve by its first "a". It waits until the end of the question has been in view, and while a typed reply is not sent ([ADR 28](0028-the-question-comes-first-in-the-window.md)) |
| Other keys | A key counts only after a second with no typing. Held keys and shortcuts such as Ctrl+A never count |
| A question | It goes to whoever is driving the window, and the decision stays open ([ADR 20](0020-one-window-that-can-be-driven.md)) |
| A reply | The walk stops until the agent has answered it ([ADR 22](0022-the-command-teaches-the-agent.md)) |
| A closed window | The walk stops, and nothing is approved |
| A receipt line that cannot be read | The walk does not start, and the line is named |
| Text from a plan or a model | It is shown as text, and can never run as code |

The messages between the window and the harness are as the spec has them.

## What follows

- Good: an approval means that the owner saw that decision and chose it.
- The first version opened a window for each decision and paid a model to answer questions. ADR 20 replaced both.
