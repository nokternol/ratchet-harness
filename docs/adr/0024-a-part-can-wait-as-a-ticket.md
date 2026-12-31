---
status: accepted
date: 2026-12-31
rule: 'An approved plan can be saved as tickets, one for each part. A ticket holds all that a person or the harness needs, with nothing else to hand. The harness writes files and never posts. A part that is picked up is reviewed and approved again, as the code or the ticket may have changed.'
---

# 24. A part can wait as a ticket

## The problem

An approved plan could only be built at once, on one computer: plans are never committed. Teams plan now and build later, often with someone else doing it. A part's own file did not hold its tests, its contract or what the owner had agreed.

## The decision

- `ratchet tickets <name>` writes a page for people and a file for the harness, for each part. It asks no model, so it costs nothing.
- The file holds a whole plan file for that part alone. The contracts of earlier parts are there as background, not as work.
- Every ticket is read back and checked as a plan before any is written.
- **The harness posts nothing.** The agent does, with the tools it has, once the owner has said where and who can read it. So any tracker works.
- `ratchet pickup <file>` starts from the file, or from a page that holds it in one code block. It names what is missing and what has changed since.
- **A ticket is not trusted.** Anyone who can edit the tracker can change it. It goes through the outside review and the owner's approval like any plan, and the last screen shows the files it may change and the harm it admits to.
- If its words are untouched, the part is built as it was cut, with no model asked to cut it again.

## What was turned down

- **Posting to trackers from the harness.** It would need keys, and code for each tracker, to do what the agent can do already.
- **Trusting a mark that shows a ticket is untouched.** The code around it moves on, so it needs a fresh look anyway.

## What follows

- Good: a fresh session, or a person with no harness, can build a part.
- Bad: a picked up part costs one more review, and one more look from the owner.
- The harness does not know what happens to a ticket. If the plan changes, the tickets are made again.
