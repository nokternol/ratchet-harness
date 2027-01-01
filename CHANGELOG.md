# Changes

Ratchet is in alpha until 1.0.0, so a new version may ask you to change something. Newest first. What you must do is under "On each computer" and "In each project". `ratchet init` shows both after an update.

## 0.8.0

- **`ratchet replay <plan> <step>` shows what happens in one step.** It does the step again in a copy of the project, and reports every model call, every command and every silence.
- **Every run keeps a trace of each step:** each call as it starts and as it ends, with what was sent and what came back. It is cleared when the step goes as meant, or once a look back has found the cause. When that is Ratchet itself, it stays, and the run says how to raise it.
- **The look back covers the writing of tests too,** and reads every call. When that does not show the cause, it replays the step.
- **You can see each refused try at writing tests,** with the model, the time and the reason. Before, a build could say nothing for minutes.
- **Four faults that refused good tests are gone:** a name with other capitals, a stand-in that a browser cannot import, one that an earlier run left behind, and a file under test that is reached through a helper.
- **The builder is told what the plan agreed for each file it writes,** on every try. Before, that was lost once the tests were written.
- **A reply cut off at a model's length limit is called that,** not "not valid JSON". A message too long for Google's command goes to the next model. That command cuts the end off and does not say so.
- **A reply is used whole or not at all.** One that cannot be used changes no file, is never called a failed build, and does not hide what still fails.
- **A run checks the project before it asks any model.** When a file outside the work is at fault, it stops, names the file, and gives the command that mends it if there is one. Before, a model could be failed for the format of a file it may not write.

### On each computer

- Nothing.

### In each project

- Mend what `ratchet run` names, if it stops before it asks a model. Your project failed its own checks already.

## 0.7.0

- **A model that wrecks a file no longer hands the wreck to the next one.** The next model starts from the best work so far, and is told what that work failed.
- **Models change part of a file.** Before, they had to send a whole file back to change one line, which was slow, and could cut a long file short.

### On each computer

- Nothing.

### In each project

- Nothing.

## 0.6.0

- **You can see how a build goes.** `ratchet run` now gives each part's place, such as `[15/20]`, the model, the try, the time, how many faults are left and the first of them. Each pass gives new totals. Parts built earlier are one number, not a line each.
- **A model is no longer stopped after 30 turns.** It is stopped when it goes in circles, or after 20 minutes. What it has written is then checked. Before, finished work was thrown away unread.
- **Mutation testing looks only at the lines that changed.** Before, it took all lines from the first change to the last, which could make it run out of time.
- **When mutation testing runs out of time, the model is not blamed,** and it is not run a second time.
- **A part that no model can finish is handed back to your agent to investigate,** with its last fault, its code and what waits for it.
- **The log of each try says how long the model and the checks took.**

### On each computer

- Nothing.

### In each project

- Nothing.

## 0.5.0

- **Running a plan again is quick.** `ratchet run` remembers which parts passed. If nothing has changed since, it goes straight to the first part that is not built. Before, it ran all your tests again for each finished part.
- **After a change, finished parts are checked together** in one run of your tests, not one run each.
- **You see what it is doing.** It says when a part starts, and which model's try failed and at what.
- **`ratchet run <name> --fresh`** checks again what passed before. Use it after a change that git does not see, such as to `.env` or `node_modules`.

### On each computer

- Nothing.

### In each project

- Commit the new skill files.

## 0.4.1

- **No company's agent is favoured.** Codex and Antigravity are now recognised as the planner, as Claude Code was, so a plan goes to the other companies first whichever agent made it. Before, a plan made in Codex could be reviewed by Codex as if it were an outsider.

### On each computer

- Among models of the same strength in `~/.config/ratchet/models.json`, put last those of the company whose agent you plan with. 0.4.0 said to put Claude's last, which is only right if you plan with Claude.

### In each project

- Commit the new skill files.

## 0.4.0

- **A plan is still reviewed when a reviewer is out of usage.** The next one listed takes over: the strongest from another company first, then the next, then a fresh copy of Claude. Before, one model was asked, and the plan stopped if it could not answer.
- **With only Claude, a fresh copy reviews the plan.** Before, nobody else did.
- **The other work of the strongest model carries on too.** Cutting the plan, judging gaps in the tests and saying why a model is stuck go to the next model that may start `T3`.
- **`ratchet init` shows who reviews your plans,** in the order they are asked.

### On each computer

- List every model you have in `~/.config/ratchet/models.json`, so that there is one to fall back on. Among models of the same strength, put Claude's last, as Claude already does the planning.

### In each project

- Commit the new skill files.

## 0.3.2

- **It builds in a project whose tests are in several Vitest packages.** Before, each part stopped with "vitest: it did not run".
- **Mutation testing works in a project that has a link to a folder.** Before, Stryker stopped as it copied the project. The linked folder is left out of its copy.

### On each computer

- Nothing.

### In each project

- Nothing.

## 0.3.1

- **`ratchet check` works in a project that has a link to a folder.** Before, it stopped with "git: it could not hash the files".

### On each computer

- Nothing.

### In each project

- Nothing.

## 0.3.0

- **See what your reply did to the plan.** The window stays open after a reply and says what your agent is doing. It then lists what is gone, new or altered, and the questions added or dropped. Ratchet works the list out itself.
- **A plan is now short to read.** Each thing it does is one headline, marked as something you said, something in the project, or a guess. Guesses and open questions come first.
- **The other company's model checks each change before you see it.** Before, it checked once, after you had agreed everything.
- **You are asked again if the lines shown with something you agreed have changed.** You are not asked again if they only moved.
- **Add your own guidance** to each step of a plan, with `"guidance"` in `ratchet.json`. Updates never touch it.
- **Cheap models no longer write a plan's decision records.** Your agent was told to write them too, so the work was done twice.
- **Your agent tells you when a newer version is out,** as you start a plan. It asks GitHub at most once a day. `"updates": false` in `ratchet.json` stops it.

### On each computer

- Nothing.

### In each project

- Commit the new skill files.
- In a plan you are part way through, your agent may ask again about something you agreed. Its behaviours show as guesses until your agent gives each a reason.

## 0.2.3

- The decision window closes as soon as your agent has your answer, and opens again for the next question. Before, it stayed open with nothing to do in it. It still stays if you have typed something and not sent it.

### On each computer

- Nothing.

### In each project

- Commit the new skill files.

## 0.2.2

The decision window has a new design.

- **The question comes first.** The code it rests on is listed next, then what you and your agent said. Before, an old discussion could push a new question out of sight.
- **The answers stay in view,** however long the words are. The reply box is always open.
- **Agree waits** until you have seen the end of the question, and while you have typed a reply and not sent it. Unsent words never move into another decision unless you ask.
- **Words link to code.** Click a file, a line or a name in the text to see it.
- **You can resize every part** by dragging the bars between them, and put the sizes back with one click. A wide window puts the decision beside the code. A small one puts it below.
- **Code has colours in about 30 languages,** where only JavaScript and TypeScript had them. Plans and other Markdown files do too.
- **Light and dark** follow your computer's setting.
- **It works better with a keyboard or a screen reader.** New decisions are announced, and the arrow keys move between files.
- A file that cannot be shown now says why. The harness's own `.plans` folder is no longer listed.

### On each computer

- Nothing.

### In each project

- Commit the new skill files.

## 0.2.1

- The words for planning, reviewing a plan and answering the owner now all follow one pattern. It draws out what a top professional would do, their sources, methods and proof. The steps and checklists are gone. The models that build keep their tight guards.
- A decision record now holds the reasons that a future maintainer could not work out from the code. They no longer go in code comments. If the project keeps no records yet, your agent starts them in `docs/adr`.
- Your agent tells the project's own agent file, such as `CLAUDE.md`, where the records are. It never makes one for this.

### On each computer

- Nothing.

### In each project

- Commit the new skill files.
- If the project keeps decision records and has an agent file, check that the file says where they are.

## 0.2.0

- Follow a name through the code in the decision window: click it, or type it in the Find box. Back returns you to where you were.
- Answer your agent in the chat while a decision waits. The window lets go of the question.
- Save an approved plan as tickets, and pick one up later in any copy of the project.
- The outside reviewer can ask to see more files and search the project, so it can check what a plan never mentions.
- Planning now names the methods, documents and tools that the work calls for. The agent writes those documents, such as a decision record, once you approve.
- `ratchet update` says how to get the newest version. `ratchet version` says which you have.
- `ratchet init` also finds settings that have gone stale: advice for a check that is gone, protected files that are not there, and checks whose program is missing.

### On each computer

- Nothing. Your model list still works as it is. To have another company review your plans, list its command with `"starts": "T3"`.

### In each project

- Commit the new skill files. They let you say "pick up this ticket" to your agent.
- Nothing in `ratchet.json` or `ratchet.config.ts` needs to change.

## 0.1.0

- The first version. Its package said 1.0.0, before the numbers were put right.
