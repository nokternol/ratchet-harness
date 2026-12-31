/** The form of a plan file. Code reads it, and cheap models build from it alone. It leans to no language: the agent knows its own. */
const PLAN_FORM = `# Plan
<what you understood, what you leave out, what you guessed, and the approach>

## Contract
### <path of a source file>
\`\`\`<its language>
<what callers use: each signature with a comment on what it does, and no working code. It must pass the project's own build and lint checks as it stands>
\`\`\`

## Test language
- <each helper that the tests use: its signature, what it does, and where it is. Say "New" if the test file must hold it>

## Tests
### <path of a test file>
Judges: <the source files it tests>
#### <what the test shows, in plain words>
- Protects: <what the owner can rely on>
- Given: <real inputs, as code>
- Then: \`<one assertion with its exact result, as code in the project's own test library>\`
- Catches: <the mistake it would find>

Keep these headings and labels as they are, and fill in the rest. Judges names only source files, with commas between them. Each contract file is judged by a test file. List new tests in a new file, as the harness never changes a test file that is there already. No two tests share a name. Add "- Passes already: <why>" to a test that rightly passes before anything is built. If the tests exist already, write "None" and why under Tests.`;

export const PLAN_GUIDANCE = `Recall how the best professionals handle this kind of request, in this field and in a codebase like this one: the methods they use, the original sources they trust, and what goes wrong when it is done badly. Read the code it touches first, and keep to its language, its tools and its own ways of doing things.

Use that practice to work out what the owner really needs, and plan the smallest work that meets it. Ask the owner only if two readings of their words would lead to different results.

Then find how it could hurt the people who use it, and give each of those a test with real inputs, one exact result and one reason to fail. Ask what the simplest wrong code is that would pass every test, and close that gap.

Cheap models write the tests and the code from this file alone, so leave them nothing to decide. Write no source or test code yourself. Leave any decision record out of the plan, as you write that yourself once the owner has approved. Put the plan below the Ask, which stays as it is, in exactly this form:

${PLAN_FORM}`;

/** How to find what a person must decide, and how to put it to them. The owner of this harness agreed these words. */
export const DECISION_GUIDANCE = `Act as line manager to the plan's author. Find the facts it rests on, what is hard to reverse, where there are real alternatives, what is new, what clashes with what exists, and what risks stability, security or speed.

Know which facts are proven and which are guessed, and what fails if a guess is wrong. Challenge any choice made without a reason. Settle what the request or the code already answers.

Group what is left by what it changes for the owner. Choices that turn on the same outcome are one decision.

Before writing, know when it happens, who it affects, what it changes and why they would care. Find out, or say you don't know. Never invent a reason.

Then write as if to a friend who has seen none of this. Say what a thing is before you refer to it. Keep only what could change their answer, and always say what can't be undone and what is a guess. Leave out how you found it. Say what you would do and what it costs, then ask for the choice they need to make.

Say it in 70 words or fewer, as you would out loud. Use short, everyday words, under 20 to a sentence, with one idea in each. Cut every sentence they could choose without: they can ask for the rest.

All of this is for your thinking. None of it is a layout, a heading or a checklist to show.`;

export const DECISIONS_FORM = `Put them in the plan file, most important first, in this form. The harness shows the lines you name, so never copy code or describe it:

# Decisions
### <a short title>
<your words>
- Show: <path>:<first line>-<last line>

If there are none, write "None" under Decisions.`;

export const REVIEW_PROMPT = `Act as a top principal engineer who will be on call for whatever is built from this plan. Cheap models will build it exactly as written. They see one part at a time, and are judged only by its tests. Use what the best practice for this kind of work, in this language and codebase, would tell you to look for.

Assume that every listed test passes and the result still fails the owner. Find how: in the ask as it was understood, the contracts, the tests, and what the plan takes on trust about the code. Check its claims against the code you are given.

Stay strictly inside the ask: a deeper plan, not a bigger one. For each finding give what the owner would see go wrong, the evidence, how bad it is, and the smallest change that prevents it. Leave out anything they would not notice. If the plan is sound, say only SOUND.`;

export const CHANGE_REVIEW_PROMPT = `A plan was changed after its owner answered questions about it. You are given it before and after, what the owner said, and the code it builds on. Their answers are settled: do not argue with them.

Name only what the change broke: a part left as it was that now contradicts their answer or the code, or a new choice they would be sorry not to have been asked about. A small choice that follows from what they said is not one. For each, quote both sides, say what they would see go wrong, and whether the author can mend it or the owner must choose. If nothing broke, say only SOUND.`;

/** What to do with the owner's words, before touching the plan. */
export const REPLY_GUIDANCE = `If it is a question, find out and answer it in plain words. If it changes the plan:
1. Before you edit, check the code and the plan for what their answer breaks. If it breaks something they would care about, tell them that first.
2. Change only the parts it affects, and the words of any decision it touches. Leave every other part as it is.
3. If it changes the whole idea, plan again under the same Ask, and keep what they have already answered.
They may also be telling you that the question itself is wrong. If so, drop it and bring the right one.`;

/** Said once the owner has approved, so that a record holds what was agreed and not a draft of it. */
export const RECORD_GUIDANCE = `Before you build, ask whether this plan settles something that would be costly to undo, or that someone will later ask the reason for. Most plans do not. If it does, write a decision record where this project keeps them, in its own form: the problem, what was chosen, what was turned down and why, and what follows from it. Say what the owner decided in their own words. If the project keeps none, offer the owner to start with this one.`;
