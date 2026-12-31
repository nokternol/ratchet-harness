# Changes

Ratchet is in alpha until 1.0.0, so a new version may ask you to change something. Newest first. What you must do is under "On each computer" and "In each project". `ratchet init` shows both after an update.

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
