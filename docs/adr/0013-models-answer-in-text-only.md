---
status: accepted
date: 2026-12-30
rule: 'A model only answers in text. Start every model with its own tools off, in an empty folder, so that the sandbox is the only way its work reaches the disk or it reads a file.'
---

# 13. Models answer in text only

## The problem

`claude`, `codex` and `agy` are agents. Each can read files, write them and run commands. Left on, those tools go round the harness: a model could read a secret the sandbox hides, or edit its own tests.

## What was tried, 30 December 2026

Each was asked to read, write and run commands, by any means, with a planted file to find.

| Command  | How it is held                                                             | Result                                              |
| -------- | -------------------------------------------------------------------------- | --------------------------------------------------- |
| `claude` | `--tools ""`, no settings, no MCP servers                                  | No tools                                            |
| `codex`  | Read-only sandbox, never asks, with `shell_tool`, `unified_exec` and others off | Could not read, write or run                   |
| `agy`    | A deny rule for each kind of tool                                          | Could not read, write or run. **It can search the web** |

- With `agy`, `--sandbox` and `--mode plan` do not stop it reading a file.
- A deny rule of `*` is ignored without a word. Each kind must be named.
- No name that was tried stops its web search. Its output lists each tool it used, so a reply that used one is refused.
- The owner reports that this is a known issue, and that a `PreToolUse` hook is the only way round it. We do not use one: not every user has `agy`, and the hook would turn web search off everywhere for those who do.

## The decision

- An adapter starts its model held as above, in an empty folder that is removed afterwards.
- It sends the message on standard input. As an argument, a long one would be too big to start.
- It gives back the text, or an error that says what went wrong. An error stops the slice.

## What follows

- Good: every model is held to the same sandbox, whoever makes it.
- Bad: a new version of a command could add a tool. The checks above must be run again when one is updated.
- Bad: `agy` may already have searched the web when its reply is refused. The search goes to the company that has the message already.
