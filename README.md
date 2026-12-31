# Ratchet

Say what you want built. Your agent plans it, you settle the few things only you can, and cheap models write the code.

- **You decide less.** Another company's model attacks the plan first. You see only what is left, one decision at a time, with the code beside it.
- **You pay less.** Your strong model plans. The cheapest model on your list that is able to writes the tests and the code. A stronger one steps in only when it gets stuck.
- **Nothing is taken on trust.** Every try must pass the plan's tests and your project's own checks.

Built for Claude Code. It runs on Linux and works with any language: you say how your project is built and tested. TypeScript projects need no set-up.

## Install

**Let your agent do it.** Open Claude Code in the project you want to use this in, and say:

> Install this for this project: https://github.com/nokternol/ratchet-harness

**Or do it yourself.** Follow the same steps.

### Steps, for you or your agent

1. Check what is needed: Linux, git, and Node 26 or later (`node --version`). If Node is older, ask the owner how they want it updated.
2. Get the harness, build it and install the command. Do this outside the project. Leave the folder afterwards, and delete it if you like: the command does not need it.

   ```sh
   git clone https://github.com/nokternol/ratchet-harness ratchet-harness
   cd ratchet-harness
   npm ci
   npm run build
   npm pack
   npm install --global ./ratchet-harness-*.tgz
   ```

3. Check that it works: `ratchet` prints what to do first.
4. Go to the root of the project that will use it, and run `ratchet init`. It adds a short skill file there. It then lists what is still missing, such as models or tools, and says how to add each one.
5. Work through that list, and run `ratchet init` again until nothing is left. Then run the two checks it names.
6. Start a new Claude Code session in the project, so that it finds the skill file.

**If you are the agent:** ask the owner before you install a tool, change their Node, or list a model that costs money. Only they know which models they pay for. Never write a key in a file. When you finish, tell them what you added and what to type next.

To update, do step 2 again. To remove it, run `npm uninstall --global ratchet-harness`, and delete `.claude/skills/ratchet` and `.agents/skills/ratchet` from the project.

## Use

Start a new Claude Code session and type:

```
/ratchet Let me add up lengths of time like 1h30m from the command line
```

| Step       | Who                     | What happens                                                                                                                         |
| ---------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Plan    | Your agent              | Works out what you need, and writes one file: `plans/<name>.md`                                                                      |
| 2. Attack  | Another company's model | Looks for how the plan could pass its tests and still fail you                                                                       |
| 3. Decide  | **You**                 | A window shows each decision. Agree, or reply with a question or a change                                                            |
| 4. Approve | **You**                 | Agree the plan as a whole. It is then fixed, and cut into parts Your agent then writes a decision record, if the choice deserves one |
| 5. Build   | Cheap models            | Write the tests, then the code. The checks judge every try                                                                           |
| 6. Look    | **You**                 | Try it, then commit it. The harness never commits, merges or pushes                                                                  |

Small edits skip all this. Just ask for them.

### If the plan turns out to be wrong

The agent mends the plan file and runs `ratchet next <name>` again. Another model checks what the change broke, you approve it, and `ratchet run <name>` carries on from what is built.

### When you decide

- **Reply with anything.** Ask why, disagree, or say the question is wrong. Talk never counts as a yes: only the Agree button does.
- **If you change your mind,** the agent first checks what that breaks and tells you. It then changes only those parts. What you agreed stays agreed unless its words change.
- **If the agent has gone quiet,** tell it to carry on. Nothing is lost if a session ends: any new session can pick the plan up.

## How the agent knows what to do

The command tells it. Each `ratchet` command ends by naming the next one, so there is nothing to learn and no long instructions in every session.

| Command                               | What it does                                            |
| ------------------------------------- | ------------------------------------------------------- |
| `ratchet`                             | Says what to do first, and which plans are in progress  |
| `ratchet init`                        | Leads the agent through models, tools and settings      |
| `ratchet start <name> "<your words>"` | Makes the plan file, and says how to plan               |
| `ratchet next <name>`                 | Does the next step: check, review, decide, approve, cut |
| `ratchet run <name>`                  | Builds the approved plan                                |
| `ratchet check`                       | Runs the project's checks, once for the same code       |
| `ratchet models`                      | Asks each model for a short answer                      |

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
- List a second company if you can, so that someone else reviews your plans.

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

`tries` and `mutationScore` in `ratchet.json` set your own limits for each kind of work, such as `"tries": { "T1": 5 }`. The defaults come from trials of a few models on one project, so change them to suit yours.

## What leaves your machine

The reviewer is sent your request, the plan, the names of the project's files, and the text of the files that the plan names, and of the build files at the project's root. If you change the plan by replying, it is also sent what you and the agent said in the window. The builders are sent the files they work on. A file that git ignores is never sent to the reviewer.

## Limits

- **Most trials so far were in TypeScript.** In other languages, the harness checks less of each test it has written: the listed names and assertions must be there, and the file must fail before the code is built.
- **Approval is a safeguard, not a lock.** Agents are never given a way to approve. But a program with your full access to this computer could forge the files.
- **The agent chooses what to ask you.** If it misses a choice, the last screen still shows you the whole plan.
- **The window needs a browser on this computer.** There is no way to approve over a remote connection yet.
- **You cannot follow code in the window yet,** such as jumping to where something is declared. The Open editor button takes you to the line.

## Not built yet

Saving the parts of an approved plan as tickets, to build later. People would read a plain task. The harness would build from the file attached to it, once a fresh session has checked it against the code as it is by then.

## Working on Ratchet itself

`npm run check` runs every check. `npm run smoke` installs the package in an empty folder and takes a plan through it: run it before a release. [docs/design.md](docs/design.md) says how it works, and `docs/adr` says why.

## Licence

[ISC](LICENSE): use it, change it and share it, as long as you keep the notice.
