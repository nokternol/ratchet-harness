# Design

How the harness works, and the rules that must always hold. It began from a written request, called "the ask" here and `.spec` in the older decision notes, which is not published. The table says where the work left it, and why.

| The ask                                        | Now                                                 | Why                                                                                    |
| ---------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Four yes or no risk signals in `SignalsSchema` | One field, `harm_past_checks`                       | [ADR 1](adr/0001-grade-risk-by-one-bar.md)                                             |
| SARIF and JUnit XML readers                    | Each tool's own structured data, scoped to the edit | [ADR 2](adr/0002-read-tools-as-structured-data.md)                                     |
| Tools chosen for being common                  | Fast tools with structured output, installed safely | [ADR 3](adr/0003-prefer-fast-structured-tools.md)                                      |
| A pack called `ts-node`                        | `typescript`                                        | `ts-node` is a tool we do not use. Node runs our TypeScript itself, with no build step |
| Causes of a stall, found once                  | Mended during the run, and kept as proven lessons   | [ADR 4](adr/0004-heal-while-running.md)                                                |
| A receipt, written and audited by models       | The planning agent writes the decisions in the plan | [ADR 22](adr/0022-the-command-teaches-the-agent.md)                                    |

How to take an idea through to built code: [README](../README.md).

## How we know it is right

- Each slice's own tests, then `tsc --noEmit`, `biome check` and `vitest run`.
- One real run: the cheapest model in the user's list builds a small slice, with nothing mocked.

## Flow

```mermaid
graph LR
  D[Request and plan] --> R[Review by another company]
  R --> H{Owner decides}
  H -- no, with a reason --> D
  H -- yes --> K[Cut into slices]
  K --> C[Compile: grade, order, check]
  C -- faults --> K
  C --> W[(.plans)]
  W --> E[Run one slice]
  E --> G{Gates}
  G -- pass --> N[Next slice]
  G -- fail --> S{Stalled?}
  S -- no --> E
  S -- yes --> T[Find the cause]
  T -- mend and retry --> E
  T -- stop --> X[Put files back, skip dependants]
```

## Rules that must always hold

### Plan

- **Grade.** Code sets it from the signals.
  - **T3:** a mistake could pass the slice's own checks and do harm that putting its files back would not undo. The planner judges this, and names the harm.
  - **T2:** not T3, but it uses outside I/O or more than one file. These are facts, not judgements.
  - **T1:** everything else.
- The grade sets the least a slice is held to: its gates, its tries and its mutation score. A plan may add gates, never drop one.
- The plainest work names the one exact file it writes.
- The compiler takes drafts without a grade and adds it. Reading a plan back rejects a grade that does not match its signals.
- An oracle is one exact file, not a glob. No slice may write any slice's oracle, not only its own.
- Paths are relative to the repo. `..` and absolute paths are refused.
- A plan is written to a temporary folder, then renamed. A cut plan is replaced only once the owner approves a changed one.
- `receipt_sha256` is the hash of the decisions the owner approved, word for word.
- Reading a plan back checks the run order again: every slice exactly once, and none before a slice it depends on.

### Any language: the pack is the seam

- The harness names no tool and no language. It knows five stages, and asks a **pack** for a gate for each. A project may add checks of its own, under any name.
- A gate takes the repo and the slice's tests, and returns a pass or a list of failures. How it gets them is its own business.
- TypeScript, Biome, Vitest and Stryker are the gates of the built-in `typescript` pack. They are defaults and nothing more.
- `ratchet.json` lays a project's own commands over the pack ([ADR 23](adr/0023-a-project-brings-its-own-checks-and-advice.md)). With a test command and no pack, any language works.
- `ratchet.config.ts` may export a `PackFor` function for what commands cannot do.
- A project that says none of this, and has no `tsconfig.json`, is refused with a message. It is never checked by the wrong tools.
- No guidance leans to a language. How a language's tests are read belongs to its pack.
- A pack also brings its context reader and its one-way doors. No slice may write `ratchet.json`, `ratchet.config.ts` or a file that the project protects.
- Lint fails if `src/core`, `src/compiler` or `src/gates` imports from `src/packs`.

### Gates

- Stages always run in this order: build, lint, test, the project's own checks, mutation, security. The first failure stops the run.
- A tool that is missing, crashes, times out, gives unreadable output, or finds no tests is **broken**. Broken is never a pass, and no model is asked to fix it.
- A test file that cannot load because its code is not written yet is an ordinary failure, for the model to fix. Vitest reports it as a failed case, not as no tests.
- A slice that names a gate its pack lacks is refused before any model is called.
- The fingerprint covers stage, file, code and message, repeats included, before the list is cut to 15. It leaves out line numbers, because an edit moves them.
- The pack is made for each slice: `packFor({ slice, pendingOracles })`. This carries the mutation threshold. It also lets the build gate ignore the tests of slices not built yet, which would otherwise fail type checks.

### Ratchet

- Stalled means a fingerprint seen before, or three failures in the same stage where the count never fell. Reaching a later stage is progress.
- The iteration limit is per model. When it runs out, or the cause cannot be found, the next model in the list carries on ([ADR 15](adr/0015-finish-the-work-then-look-back.md)). After the last model, the slice stops and the owner is asked.
- No count of turns ends a try. It ends when the model says so, when it goes in circles, or when its time is up, and what it wrote is checked ([ADR 30](adr/0030-a-try-ends-when-nothing-new-comes.md)). [What decides how long a build takes](throughput.md) lists every limit.
- The next model starts from the best work so far, not from what the last try left ([ADR 31](adr/0031-the-next-model-starts-from-the-best-work.md)).
- The harness decides whether a wider scope crosses a one-way door. The model's answer can only add a stop, never remove one.
- A wider scope that reaches an oracle stops the slice.
- A mend that adds nothing new, names a file that is not there, or asks to write a pattern instead of exact files is not a mend. The next model takes over ([ADR 10](adr/0010-a-slice-widens-by-exact-files.md)).
- After a mend, stalls are counted afresh. The iteration limit is not.
- Paths are matched with hidden files and folders included, so a one-way door inside one is still a door.
- An unreadable verdict is asked for once more, then the next model takes over.

### Writing files

- A path that goes through a link is refused.
- `.git`, `node_modules` and `.plans` can never be written.
- Gate settings (`package.json`, `tsconfig.json`, `biome.json`, `vitest.config.ts`) count as one-way doors. A slice may write one only if its plan names that exact file. A pattern that covers it is not enough.
- T2 and T3 ask for tools as JSON text, because `LlmClient` only returns text. T2: read a listed file, write, finish. T3 adds: read any file, list files. "Any file" means any that git does not ignore, so that a secret in an ignored file is never sent to a model.
- A stopped slice has its files put back. Slices that depend on it are skipped. Others carry on.
- A slice is shown the files that the slices it needs were to write. In the first real run it was not, and wrote its own faulty copy of a function that was there already.
- Before any model is called, the slice's gates run. If they pass, it is reported as already passing. So a stopped run is started again with the same command.

### Sign-off

- Only the Agree button approves. A reply, a key press, an answer in the chat, a closed window or a lost connection never does.
- The owner can follow a name through the code, or answer in the chat instead ([ADR 25](adr/0025-follow-code-and-answer-anywhere.md)).
- An approved plan can be saved as tickets and built later from any copy of the project ([ADR 24](adr/0024-a-part-can-wait-as-a-ticket.md)). A ticket is reviewed and approved again.
- The outside reviewer has no tools. It asks for files and searches by name, and the harness fetches them, never from a file that git ignores.
- A reply stops the walk until the agent has answered it.
- After a reply, the owner sees what it did to the plan, as headlines that code compared ([ADR 29](adr/0029-the-owner-sees-what-a-reply-changed.md)).
- The server accepts one client, with a one-time secret in the address and a matching origin.
- Each answer names the decision that was in view, so a late or repeated one cannot approve the next.

## Known limits

- A model can still silence a check with a comment such as `@ts-expect-error`.
- Slices run one at a time.
