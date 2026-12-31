---
status: accepted
date: 2026-12-30
overrides: Architectural decision "Tool Surface" in .spec, which ties T1 to a local 9B model
rule: 'A grade describes the work, never a model. Each user lists the models they have, cheapest first, and the hardest grade each may start. No model, company or size is named in the harness, except in an adapter or a default.'
---

# 9. Each user lists their own models

## The problem

The design assumed one person's set-up: a 9B at home, then paid models. Another user may have a 35B, or only Claude, or three companies' command-line tools. The same slice should run for all of them.

## The decision

Two questions are kept apart:

- **How hard is the work?** The plan's grade, `T1` to `T3`. It is the same for everyone.
- **Which model starts it?** The user's list. It belongs to the user and the machine, so it is never in the project or the plan.

The list is `~/.config/ratchet/models.json`, cheapest first:

```json
[
  { "name": "local", "via": "openai", "url": "http://localhost:8080/v1", "model": "my-model", "starts": "T1" },
  { "name": "luna", "via": "codex", "model": "gpt-6-luna", "starts": "T2" },
  { "name": "opus", "via": "claude", "model": "opus", "starts": "T3" }
]
```

- `via` picks the adapter: any server that speaks the OpenAI format, or the `claude`, `codex` or `agy` command. An adapter only starts its model and reads its answer. It decides nothing.
- `starts` is the hardest grade the model may start. The owner of a 35B may give it `T2`.
- A key is never in the file. `key_env` names the variable that holds it.

## Routing

Fixed code, no model asked:

1. The first model in the list that may start the slice's grade starts it.
2. When it can get no further ([ADR 4](0004-heal-while-running.md)), or its failure cannot be seen ([ADR 8](0008-small-models-get-faults-they-can-see.md)), the next in the list carries on from the best work so far.
3. After the last one, the slice stops and goes to the owner.
4. The strongest model, last in the list, cuts the approved plan, judges gaps in the tests and says why another is stuck.
5. A plan is reviewed first ([ADR 22](0022-the-command-teaches-the-agent.md)): by the strongest model from another company, then the next from another company, then a fresh copy of the user's own.
6. In 4 and 5, when a model gives no answer, the next that may start `T3` is asked. One company's spent allowance never stops the work while another can do it.

A plan with a grade that no model may start is refused before any model is called. One model that may start `T3` is enough to run everything.

## With no list

The harness looks for the commands that are installed and uses those, so a user with only Claude has nothing to set up. A server at home is never guessed at: it must be listed. `ratchet models` shows the list in use, and asks each model for a one-word answer to prove that it works.

## What this changes in ADR 8

Its rule stands for any model that starts only `T1`. Which models those are is the user's choice.

## Later

`starts` is the user's judgement at first. The record of tries that [ADR 4](0004-heal-while-running.md) keeps can then show, for each model, which grades it finishes, and suggest a better setting. That replaces experiments outside the harness.
