# Ratchet

Say what you want built. Your agent plans it, you settle the few things only you can, and cheap models write the code.

- **You decide less.** Another company's model attacks the plan first. You see only what is left, one decision at a time, with the code beside it.
- **You pay less.** Your strong model plans. The cheapest model on your list that is able to writes the tests and the code. A stronger one steps in only when it gets stuck.
- **Nothing is taken on trust.** Every try must pass the plan's tests and your project's own checks.

**This is alpha.** It works, but commands and settings may still change before 1.0.0.

Built for Claude Code. It runs on Linux and works with any language: you say how your project is built and tested. TypeScript projects need no set-up.

## Install

**Let your agent do it.** Open Claude Code in the project you want to use this in, and say:

> Install this for this project: https://github.com/nokternol/ratchet-harness

**Or do it yourself.** Follow the same steps.

### Steps, for you or your agent

1. Check what is needed: Linux, git, and Node 26 or later (`node --version`). If Node is older, ask the owner how they want it updated.
2. Install the command. This gets the newest release, ready built:

   ```sh
   npm install --global https://github.com/nokternol/ratchet-harness/releases/latest/download/ratchet-harness.tgz
   ```

3. Check that it works: `ratchet` prints what to do first.
4. Go to the root of the project that will use it, and run `ratchet init`. It adds a short skill file there. It then lists what is still missing, such as models or tools, and says how to add each one.
5. Work through that list, and run `ratchet init` again until nothing is left. Then run the two checks it names.
6. Start a new Claude Code session in the project, so that it finds the skill file.

**If you are the agent:** ask the owner before you install a tool, change their Node, or list a model that costs money. Only they know which models they pay for. Never write a key in a file. When you finish, tell them what you added and what to type next.

To remove it, run `npm uninstall --global ratchet-harness`, and delete `.claude/skills/ratchet` and `.agents/skills/ratchet` from the project.

## Update

Open Claude Code in a project that uses it, and say:

> Update ratchet for this project: https://github.com/nokternol/ratchet-harness

Or follow the same steps. They work from any version:

1. Let any build or open decision window finish, in every project.
2. Run the install command above again. All the guidance your agent follows is inside the command, so this updates that too.
3. In each project, run `ratchet init`. It updates the skill files, says what is new since the version the project was set up with, and lists what to change.
4. Commit the skill files, so that the rest of the team gets them. Then start a new Claude Code session.

| What                                   | What an update does to it                                                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Skill files in the project             | Replaced, unless someone changed them. Then the agent shows you what is new, and you merge it                                      |
| Your model list                        | Never changed. `ratchet init` says if it no longer works, and `ratchet models` finds a model that has been retired                 |
| `ratchet.json` and `ratchet.config.ts` | Never changed. `ratchet init` finds advice for a check that is gone, files that are not there, and checks whose program is missing |
| Plans in progress                      | Kept                                                                                                                               |

Your agent tells you when a newer version is out, as you start a plan. From 0.2.0, `ratchet update` says whether there is a newer version, and every command warns when a project was set up with another one. During alpha, a new version may need you to change a setting. If so, [CHANGELOG.md](CHANGELOG.md) says what to do, and `ratchet init` shows it.

## Use

Start a new Claude Code session and type:

```
/ratchet Let me add up lengths of time like 1h30m from the command line
```

| Step       | Who                     | What happens                                                                                                                              |
| ---------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Plan    | Your agent              | Works out what you need, and writes one file: `plans/<name>.md`                                                                           |
| 2. Attack  | Another company's model | Looks for how the plan could pass its tests and still fail you                                                                            |
| 3. Decide  | **You**                 | A window shows each decision and its code. Agree, or reply with a question or a change                                                    |
| 4. Approve | **You**                 | Agree the plan as a whole. It is then fixed, and cut into parts. Your agent writes a decision record, for any reason the code cannot show |
| 5. Build   | Cheap models            | Write the tests, then the code. The checks judge every try. Or save the parts as tickets for later                                        |
| 6. Look    | **You**                 | Try it, then commit it. The harness never commits, merges or pushes                                                                       |

Small edits skip all this. Just ask for them.

### If the plan turns out to be wrong

The agent mends the plan file and runs `ratchet next <name>` again. Another model checks what the change broke, you approve it, and `ratchet run <name>` carries on from what is built.

### When you decide

- **Follow the code.** Click any name, or type it in the Find box, to see where it is declared and what uses it. Back returns you to where you were.
- **Go from the words to the code.** File names, line numbers and names of code in the text are links. "The code behind this" lists every place the decision rests on.
- **Make room.** Drag the bars between the parts of the window. "Put sizes back" undoes it, and so does the next decision.
- **Answer where you like.** Reply in the window, or just tell your agent in the chat. Only the Agree button agrees, once you have seen the end of the question.
- **Reply with anything.** Ask why, disagree, or say the question is wrong. Talk never counts as a yes.
- **See what your reply did.** The window stays open and says what your agent is doing. It then lists what is gone, new or altered in the plan, and which questions were added or dropped. Ratchet works that list out itself, so your agent cannot leave anything off it.
- **Read headlines, not the plan.** Each thing the plan does is one line. The questions left and your agent's guesses are on top, and the rest is folded away.
- **The window closes once you agree the whole plan.** You can shut it at any time. It opens again when your agent carries on.
- **If you change your mind,** the agent first checks what that breaks and tells you. It then changes only those parts. What you agreed stays agreed unless its words change, or the lines it showed you do.
- **If the agent has gone quiet,** tell it to carry on. Nothing is lost if a session ends: any new session can pick the plan up.

### Save the work as tickets

Once you have approved a plan, you can put its parts in your tracker and build them later. Tell your agent:

> Make tickets for this plan

It asks which tracker you use and who can read it, then makes one ticket for each part with its own tools. The harness itself posts nothing. Each ticket has:

- **A page for people:** what they get, how to tell it is done, what must be built first, and what you agreed.
- **A file for the harness,** attached or pasted in. Anyone can also build the part by hand from the page.

To build one, in any copy of the project, save that file or the ticket's text and tell your agent:

> Pick up this ticket: `<file>`

A fresh session checks it against the code as it is now, another model reviews it, and you approve it before anything is built. A part that is still right is not planned or cut again.

## How the agent knows what to do

The command tells it. Each `ratchet` command ends by naming the next one, so there is nothing to learn and no long instructions in every session.

| Command                                | What it does                                                              |
| -------------------------------------- | ------------------------------------------------------------------------- |
| `ratchet`                              | Says what to do first, and which plans are in progress                    |
| `ratchet init`                         | Leads the agent through models, tools and settings                        |
| `ratchet start <name> "<your words>"`  | Makes the plan file, and says how to plan                                 |
| `ratchet next <name>`                  | Does the next step: check, review, decide, approve, cut                   |
| `ratchet heard <name> "<their words>"` | Takes your answer from the chat, and removes the question from the window |
| `ratchet tickets <name>`               | Writes a ticket for each part of an approved plan                         |
| `ratchet pickup <file>`                | Starts from a ticket, in any copy of the project                          |
| `ratchet run <name>`                   | Builds the approved plan. `--fresh` checks again what passed before       |
| `ratchet check`                        | Runs the project's checks, once for the same code                         |
| `ratchet update`                       | Says whether a newer version is out, and how to get it                    |
| `ratchet models`                       | Asks each model for a short answer                                        |

`ratchet next` and `ratchet run` wait for you or for models, so the agent runs them in the background.

Codex and Antigravity find the same skill file, but the whole path has only been tried with Claude Code.

## Settings

**Models:** `~/.config/ratchet/models.json`, cheapest first.

```json
[
	{ "name": "small", "via": "claude", "model": "haiku", "starts": "T2" },
	{ "name": "strong", "via": "claude", "model": "opus", "starts": "T3" }
]
```

- `via` is `claude`, `codex` or `agy` for a command you have signed in to. It is `openai` for any server that speaks that format, which also needs `url`.
- `starts` is the hardest work it may begin. `T1` is one plain file, `T2` is several files or outside services, and `T3` could do lasting harm.
- Keys never go in the file. `key_env` names the variable that holds one.
- List every model you have. When one gives no answer, such as when its allowance is spent, the next takes over.
- Among models of the same strength, put those of the company that plans last. Planning already uses its allowance.
- List a second company if you can, so that someone else reviews your plans. With only one, a fresh copy of its strongest model does.

**To have another company review your plans:** sign in to its command, `codex` or `agy`, and list it with `"starts": "T3"`. With several, each is asked only if the one before gives no answer. You need no MCP server or bridge. The harness starts the command itself, with its tools switched off. It tells the reviewer what it may look at and fetches each file or search it asks for. So every reviewer can check the plan against your code, and none can change anything.

Keep this file on your own computer. It says what you have, so it never belongs in a project.

**Checks:** `ratchet.json` in the project says how it is built, linted and tested. `ratchet init` has your agent work it out with you. Commit it, as it is the same for everyone. A Python project might have:

```json
{
	"checks": {
		"build": { "run": ["python3", "-m", "compileall", "-q", "shop"] },
		"test": {
			"run": ["python3", "-m", "unittest"],
			"runOne": ["python3", "-m", "unittest", "{file}"]
		},
		"licences": {
			"run": ["./scripts/check-licences"],
			"failure": "^(?<file>[^:]+):(?<line>\\d+): (?<message>.+)$"
		}
	},
	"protects": ["scripts/**"]
}
```

- `build`, `lint`, `test` and `mutation` are known names. Setting one replaces the built-in check. `"lint": false` switches it off. The tests cannot be switched off.
- **Any other name is a check of your own.** Every part must pass it, once its tests pass. It passes when the command ends with 0.
- `failure` finds the file, line, code and message in a line of output. Without it, the model is shown the end of the output.
- `runOne` runs a single test file. The harness needs it to write tests.
- `protects` lists files that no model may write, such as the scripts your checks rest on.
- A check that runs tests must leave out the files named in `RATCHET_PENDING_TESTS`: their code is not built yet.

With a `tsconfig.json`, TypeScript, Biome and Vitest are used unless you say otherwise. For checks that need code, `ratchet.config.ts` can export a whole pack: see [docs/design.md](docs/design.md).

### Teach your models

The harness ships with no advice for any model or language. You add what your own models and checks turn out to need:

```json
{
	"advice": [
		{
			"check": "lint",
			"contains": "no-any",
			"say": "Use unknown, then narrow it."
		}
	]
}
```

- Put it in `ratchet.json` if any model would need it, or on one model in your `models.json`.
- `check` and `contains` say when it is sent. With neither, it is always sent.
- When a model gets stuck, the harness finds out why. If a sentence of advice would have helped, it offers one for you to accept. It never adds any itself.
- Advice changes what a model is told. It can never change what counts as a pass.

### Add your own guidance

An update replaces the harness's own guidance, so never edit that. Put yours in `ratchet.json`, where no update touches it:

```json
{
	"guidance": {
		"plan": ["We release on Fridays, so a plan must be safe to stop halfway."],
		"review": ["Check every price against docs/tax.md."]
	}
}
```

- The steps are `plan`, `decide` (writing the questions), `reply` (answering you), `review` (the other company's model), `record` and `tickets`.
- Yours comes after the built-in words and never replaces them.
- If the built-in words are wrong, open an issue or a pull request, so that everyone gets the change.

### Set your limits

`tries` and `mutationScore` in `ratchet.json` set your own limits for each kind of work, such as `"tries": { "T1": 5 }`. The defaults come from trials of a few models on one project, so change them to suit yours.

## When a build goes wrong

`ratchet replay <plan> <step>` does one step of an approved plan again and reports what happens. Give the step's name or number. With no step, it lists them.

- It works in a copy, so your project is not touched. The step's own files start as its trace says they were or, with no trace, as you last committed them. Everything else is as it is now.
- It prints each model call and each command of a second or more as it ends, and says every 30 seconds what has not answered yet.
- It ends with where the time went, call by call, and how long nothing was running.
- It looks for no fault in particular, and names no cause. The folder it prints holds every call, with what was sent and what came back.

`ratchet run` keeps the same trace of each step. It clears the trace of a step that goes as meant. At the end it looks back at each of the others: it reads the trace, replays the step if that does not show the cause, tells you what to mend, then clears the trace. A trace that did not show the cause, or that a broken run left, stays for the next look back.

When Ratchet itself is at fault, the trace stays until a later version passes that step. [Raise it](https://github.com/nokternol/ratchet-harness/issues), or send a pull request: `ratchet replay` with your mended copy shows whether it works. Nothing is sent for you, and a trace holds your code, so take out what is private first.

A replay asks your models again, so it costs what the step costs.

## What leaves your machine

`ratchet replay` sends what `ratchet run` sends for that step. The reviewer is sent your request, the plan, the names of the project's files, and the text of the files that the plan names, and of the build files at the project's root. To check a finding, it may ask for any other file, or for the lines that hold a word. If you change the plan by replying, it is also sent what you and the agent said about it. The builders are sent the files they work on. A file that git ignores is never sent to the reviewer. `ratchet update` asks GitHub for the newest version, and so does starting a plan, at most once a day. Neither sends anything about you or the project. Set `"updates": false` in `ratchet.json` to stop the daily one.

## Limits

- **Most trials so far were in TypeScript.** In other languages, the harness checks less of each test it has written: the listed names and assertions must be there, and the file must fail before the code is built.
- **Approval is a safeguard, not a lock.** Agents are never given a way to approve. But a program with your full access to this computer could forge the files.
- **The agent chooses what to ask you.** If it misses a choice, the last screen still shows you the whole plan.
- **The window needs a browser on this computer.** There is no way to approve over a remote connection yet.
- **Finding a name is a text search.** It works in any language, but "Looks declared here" is a good guess, not a certainty. Two things with the same name are listed together.
- **Tickets are not kept in step.** The harness never reads or changes your tracker. If you change a plan, make its tickets again.
- **It has not been tried on Mac or Windows.**

## Working on Ratchet itself

`npm run check` runs every check. `npm run smoke` installs the package in an empty folder and takes a plan through it: run it before a release. To release, set the version in `package.json`, add it to `CHANGELOG.md`, run both, then `npm run release`. [docs/design.md](docs/design.md) says how it works, and `docs/adr` says why.

## Licence

[ISC](LICENSE): use it, change it and share it, as long as you keep the notice.
