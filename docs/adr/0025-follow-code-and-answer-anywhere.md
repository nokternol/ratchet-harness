---
status: accepted
date: 2026-12-31
rule: 'The owner can follow a name through the code from inside the window, by a text search that works in any language and says that it guesses. They can answer in the chat or the window. An answer from the chat first takes the question out of the window, and is never an agreement.'
---

# 25. Follow code, and answer in either place

## The problem

Code beside a decision helps little if the owner cannot see what calls it or where a thing is declared. And an owner who was talking to their agent had to move to the window to be heard.

## The decision

- A click on a name, or the Find box, lists every line that holds it: likely declarations first, then uses. A place opens the file at that line. Back returns to what was left, as it was left.
- The search is git's own, so it covers new files and never ignored ones. A declaration is told by the words around the name, and the page says "Looks declared here".
- `ratchet heard <name> "<words>"` takes an answer from the chat. It withdraws the question from the window before it writes anything, so a late click cannot cross it. What the owner was typing in the window stays in view, and never moves into another decision's box unless they ask.
- Only the Agree button agrees, whatever is said in the chat.

## What was turned down

- **A language server.** It would be exact, but each language needs its own, installed and running, on the owner's computer.
- **Letting the agent record a yes from the chat.** An agent that misread "sounds good, but" would approve for the owner.

## What follows

- Good: nothing to install, and it works in every language.
- Bad: two things of the same name are listed together, and some declarations are listed as uses.
