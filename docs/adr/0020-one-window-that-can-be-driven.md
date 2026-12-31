---
status: accepted
date: 2026-12-31
rule: 'The decision window is a cheap way to share what a decision rests on. One window stays open, whoever shows the decision drives it with short commands, and questions go back to them. A driver can show and ask, but only the owner''s key or click answers.'
---

# 20. One window that can be driven

## The problem

The spec chose a window of our own because it "gives the harness deterministic control over window lifecycle, line highlights, diffs, and tab closing". The first version did not give that control. Everything was fixed before the window opened, each decision opened another window, and a question went to a separate model that had not made the plan. On its first real use the owner said that it was not what they had asked for.

## The decision

One window stays open for a project. Whoever is showing the decisions, a person or an agent, drives it:

| Command | What it does |
| --- | --- |
| `ratchet window open` | Opens the window, says `open` once it has appeared, and ends when it goes |
| `ratchet window file <path>:<from>-<to>` | Shows a file with those lines marked |
| `ratchet window diff <path> [<commit>]` | Shows what changed since that commit, or since the last one |
| `ratchet window say <text> [<title>]` | Shows words, such as the answer to a question. With the decision's title, they are refused once it is no longer waiting |
| `ratchet window close <tab>` | Takes a tab away |
| `ratchet window decide <title> <words> [<n>/<total>]` | Asks, waits, and prints `approve`, `reply: <words>`, `closed` or `replaced` |
| `ratchet window shut` | Closes the window |

- **It is cheap.** The harness reads the files, so an agent names lines and never sends their text.
- **It refuses lines that a file does not have,** as marking the wrong ones misleads the owner.
- **`ratchet next` uses the same window** ([ADR 22](0022-the-command-teaches-the-agent.md)).
- **An answer is not lost.** If the program that asked is stopped, asking the same decision again gives the answer.
- **One decision is in view at a time.** A new one takes the place of one that waits. Each answer names the decision it was given to, so it cannot reach another.

## What follows

- Good: the owner sees what a decision rests on, and can ask for more without losing their place.
- Bad: with one window, a late key could reach the next decision. Keys and clicks still wait for one second without input after each decision appears (ADR 14).
- Any program run by this user can show things in the window. None can answer: answers come only from the page, whose address is secret.

## Since then

[ADR 22](0022-the-command-teaches-the-agent.md) settles what this left open: how a driver shares what matters and discusses it. [ADR 25](0025-follow-code-and-answer-anywhere.md) lets the owner follow code from inside the window, and answer in the chat. [ADR 28](0028-the-question-comes-first-in-the-window.md) settles how the window is laid out.
