---
status: accepted
date: 2026-12-31
overrides: 'ADR 15, where the next model carried on from the work as the last try left it'
rule: 'When a slice moves to the next model, the files go back to the best work so far, and that model is told what that work failed. A model changes a file that is there by naming the text to replace, and a change whose text is not there exactly once is refused.'
---

# 31. The next model starts from the best work

## The problem

A slice had one fault left in a style sheet of about 600 lines. Each model had to send the whole file back to change a few lines of it. The third put a comment in its place, saying that the file was too long to send. Every check after that failed, the slice moved up, and the next two models were given the comment to work from. They were also told that a reply was not valid JSON, which was an earlier model's mistake and not theirs.

## What was tried

| Way | What was found |
| --- | --- |
| Put the files back after any try that did worse | In 86 tries, 7 did worse. One slice did worse twice, then passed. So a model may need to go through worse work |
| Put them back only when the next model takes over | Would have stopped the wreck being handed on |
| Refuse a write that takes away most of a file | Needs a number that nobody has measured |
| Ask for changes, not whole files | On that same job the small model took 32 seconds and not 130, and the file stayed whole |

## The decision

- **Work is better** when it gets to a later check, or has fewer faults at the same one. Of two as good, the later is kept.
- **The start counts too,** but only against work that fails the same check. Half-done code often fails an earlier check than no code does.
- **A check of a project's own** has no known place in the order, so failing it is not called worse.
- **A reply that could not be used** is told to the model that sent it, and not to the next one.

## What follows

- Good: a wreck costs the model that made it its own tries, and no more.
- Bad: fewer faults is not always nearer to done. Work that was nearer can be put back.
- Bad: a model that misremembers the text it wants to change loses that try.
