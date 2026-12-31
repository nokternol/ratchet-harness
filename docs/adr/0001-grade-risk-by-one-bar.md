---
status: accepted
date: 2026-12-30
overrides: SignalsSchema in .spec/canonical_typescript_zod_contracts.md, section 3
rule: 'For each slice, ask "If this were wrong and every check passed, what would be harmed?" Name any harm that undoing the slice would not repair in harm_past_checks. Use null only when you can say why there is none.'
---

# 1. Grade risk by one bar, not a list of risky areas

## The original ask

Each slice carries four yes or no signals. Any "yes" makes it `T3_ARCHITECTURAL`:

- `touches_schema_or_migration`
- `touches_auth_or_tenant_boundary`
- `touches_concurrency_or_queues`
- `introduces_new_pattern`

## The problem

Whether work is risky is a judgement. A list of cases can only stand in for that judgement if it is complete, and it never is.

Taking a payment or sending an email could do lasting harm, yet fits none of the four. The planner would have nowhere to say so, and the slice would go to the cheapest model.

## The decision

State what all risky work has in common:

> A mistake could pass the slice's own checks and do harm that putting its files back would not undo.

One field replaces the four signals:

```ts
harm_past_checks: z.string().trim().min(10).nullable();
```

- The planner asks: "If this were wrong and every check passed, what would be harmed?"
- The answer is the harm, in words, or `null` for none. The field cannot be left out.
- Any harm means `T3_ARCHITECTURAL`.
- When unsure, name the harm.

`estimated_file_count` and `touches_external_io` stay. They are facts to look up, not judgements.

## What stays as asked

- Code sets the grade from the signals, by a fixed rule. No model picks its own grade.
- The three grades, and what each may do.
- The files in `.spec`. They record what was asked, so that this change can be checked against it.

## What follows

- Good: work nobody thought to list can still be graded as risky.
- Good: a written harm can be read and challenged at sign-off. A "yes" cannot.
- Bad: a planner can miss a harm that a named box would have brought to mind. When unsure, the model that cuts the plan must therefore name the harm. The receipt is written before there are slices, so it cannot challenge a `null`.
- A plan written with the four signals will not be read. None exists yet.

## Rejected

- **Keep the four signals.** Risky work outside them stays hidden.
- **Add an "other" signal.** The list would still set the bar, and "other" says nothing about what meets it.
- **Change the spec file.** The original ask would be lost, and the intent could drift unseen.

## Refined after the first real cut, 30 December 2026

Asked with the bar alone, a real model named harm for work that only turns text into a number, because a later slice would save that number. Nearly all of the sample plan became `T3_ARCHITECTURAL`, which leaves nothing for a cheap model.

So the harm counted is only what the slice's own code does when it runs. Harm done by a slice that uses its result belongs to that slice, whose own tests and grade must guard it.

One sample plan was cut three times with each wording:

| Slice                         | Before          | After           |
| ----------------------------- | --------------- | --------------- |
| Read a time from text         | T3, three times | T1, three times |
| Write a time as text          | T1, three times | T1, three times |
| Save and trim the history     | T3, three times | T3, three times |
| The command that saves totals | T3, three times | T3, three times |

This is one plan and one model. Watch the grades in later plans.
