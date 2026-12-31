---
status: accepted
date: 2026-12-30
overrides: tool choices in .spec that rest on how common or long-lived a tool is
rule: 'Choose tools by speed and structured output, not by age or track record. Pin every dependency to one exact version, run no install scripts, and take no release less than 7 days old.'
---

# 3. Prefer fast tools with structured output

## Context

The original ask was written by another model, Google Neon, in an earlier session. It could not see the owner's code or tool choices. Its tool choices are therefore suggestions, and its goals and protections are what bind.

This harness runs its checks after every edit a model makes. A slow check, or output that has to be tidied up, is paid for on every retry.

## The decision

When two tools can do a job, choose in this order:

1. It is safe to install, by the rules below.
2. It can check only what changed, and remembers what it has already checked.
3. It gives structured data that holds what a model needs.
4. It is fast.

Age, popularity and track record do not decide. An experimental output format is acceptable when a schema checks it, because a change then stops the run and cannot pass by mistake.

## The one limit: supply chain

A new or little-used package is a greater risk to install, so:

- Pin every dependency to one exact version, and commit the lock file.
- Run no install scripts: `ignore-scripts=true` in `.npmrc`. A package that needs one is allowed by name, after its script has been read.
- Take no release less than 7 days old: `min-release-age=7` in `.npmrc`. Most hijacked releases are found within days.
- Prefer no package at all when Node or a tool already here does the job.

## What follows

- Good: retries are quick, and each costs fewer tokens.
- Bad: a young tool may change or be dropped. Each sits behind one small gate, so replacing it touches one file.
- Bad: an urgent security fix must wait 7 days, or be let through by name.
