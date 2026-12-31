---
status: superseded by ADR 22
date: 2026-12-31
overrides: The audit of the receipt in .spec, and its retry loop
rule: 'No model checks what another chose to put to the owner. The guidance is for its thinking: it is never shown to the owner as a layout, headings or a checklist.'
---

# 21. One writer decides what reaches the owner

## The problem

A second model checked each receipt for anything hidden from the owner. It always found something more, so in one trial no receipt reached them.

The owner saw a different fault. Things were hidden by how they were put. "The new rule" points at what the agent knows and the reader has never seen. No check for missing items mends that.

The check could also widen a careful plan. It had to report what the plan left out, the writer had to add it, and an approved receipt binds the build. We have no record of it catching anything that planning or a review would have missed.

## The decision

- The writer acts as line manager to the plan's author. It finds what the plan rests on, what is hard to undo, and what is guessed.
- It groups choices that turn on the same outcome, so the owner is not asked the same thing four times.
- It then shows only what could change the owner's answer, in plain sentences.
- The second model's check is taken out, with its retries.

The words are the owner's and an agent's, agreed in a discussion on 31 December. The paragraph on length and plain words was added after the first test. Without it, a fresh agent wrote 367 words for one decision.

## What follows

- Good: a receipt always reaches the owner, for one model call.
- Bad: if the writer misses something, nothing catches it before the owner does. Measured before this change, one check under the spec's rule caught 10 of 12 lines that had been taken out on purpose.
- The limit of 12 lines is gone, as a cap could drop a decision with nobody told.
- Not done yet: code still reads each decision from a line in a fixed form, and the window still shows it under "What changes", "Live risk" and "Other option". The owner wants plain sentences there.
