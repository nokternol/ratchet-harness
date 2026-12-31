---
status: accepted
date: 2026-12-31
rule: 'Guidance lives in the command, so an update of the command updates it. Each project records the version that set it up. ratchet init brings a project up to date, says what changed since, and finds settings that no longer point at anything. It never writes over what a person wrote. Until 1.0.0 a version may need a setting changed, and the change list then says how.'
---

# 26. An update is one command, then init

## The problem

The first version could not say what version it was. Four things live outside the package and go stale as it changes: the skill file in each project, the user's model list, a project's own checks and advice, and plans in progress.

## The decision

- A release holds the built package at an address that never changes. Installing and updating are the same command.
- The skill file ends with the version that wrote it and a mark of its words. The mark shows whether a person has changed it. If not, `ratchet init` replaces it. If so, it shows the new words and leaves theirs.
- `ratchet init` prints the parts of `CHANGELOG.md` that are newer than the project, with what to do on each computer and in each project.
- **Stale settings are found, not guessed at.** `ratchet init` names a check whose program is gone, advice for a check that is not run, and protected files that do not exist. It changes none of them.
- Every command about a plan says when the project was set up with another version.
- Settings and model lists written for the first version are kept as tests. A change that stops them loading is seen, and needs a step in the change list.
- Versions stay below 1.0.0 while the harness is in alpha. The first package said 1.0.0 by mistake, and counts as 0.1.0. Its skill file has no mark, which is how it is known.

## What was turned down

- **Looking for updates by itself.** A tool that calls out unasked is a surprise. Only `ratchet update` does.
- **Changing a user's settings for them.** They hold the owner's choices.
- **Installing straight from the repository.** npm could not build it on the way in.

## What follows

- A change that would break someone's settings needs a way to read the old form, or a clear step in the change list.
- The skill files change with every version, so each update is a small commit in each project.
