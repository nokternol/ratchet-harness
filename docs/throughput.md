# What decides how long a build takes

Each limit below changes how fast a build goes, or what it costs. They are listed so that a later version can let a project or a computer set its own. Seen on 31 December 2026, on 70 tries whose model worked a turn at a time.

| What                                       | Now                            | Where                                       | Can be set today                  | What has been seen                                                                                   |
| ------------------------------------------ | ------------------------------ | ------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Turns in a row that bring nothing new      | 3                              | `idleTurns` in `src/execution/pace.ts`      | No                                | Would have ended 1 try of 70, whose work was right. No other try had 3 in a row                      |
| Time for the turns of one try              | 20 minutes                     | `mostTryMs` in `src/execution/pace.ts`      | No                                | A guess. The turn under way may end later                                                            |
| Time for one answer, or one run of a tool  | 10 minutes                     | `timeoutMs` in `src/cli/main.ts`            | No                                | Reached twice, by mutation testing of lines nobody had changed                                       |
| Runs of a check that is out of time        | 2                              | `src/gates/retry-timeout.ts`                | No                                | Doubled that wait. Mutation testing no longer runs twice                                             |
| Tries for each model                       | 3, 5 and 5, by grade           | `src/compiler/grade-rules.ts`               | `tries` in `ratchet.json`         |                                                                                                      |
| Mutants to catch                           | 75, 75 and 85 in 100, by grade | `src/compiler/grade-rules.ts`               | `mutationScore` in `ratchet.json` |                                                                                                      |
| Lines that mutation testing changes        | Only changed lines             | `src/execution/changed-lines.ts`            | No                                | 13 mutants took 2 minutes. All lines from the first change to the last were not done in 4 minutes 40 |
| Mutants tried at once                      | 1                              | `src/packs/typescript/mutation-gate.ts`     | No                                | About 8 seconds each when the tests run in a browser                                                 |
| Mends of what a stuck model is given       | 2                              | `triagePatches` in `src/execution/pace.ts`  | No                                |                                                                                                      |
| Rounds of tests added for mutants          | 3                              | `gapRounds` in `src/execution/pace.ts`      | No                                |                                                                                                      |
| Checks of all that looks built             | 3                              | `togetherRounds` in `src/execution/pace.ts` | No                                |                                                                                                      |
| Tries to write a test file                 | 3 for each model               | `src/test-writer/write-tests.ts`            | No                                |                                                                                                      |
| Which model starts, and how hard it thinks | By the list                    | The user's model list                       | Yes                               |                                                                                                      |
| Checks at once on one computer             | 1                              | The lock in `src/gates/with-lock.ts`        | No                                |                                                                                                      |
| Parts built at once                        | 1                              | `src/execution/dag-harness.ts`              | No                                |                                                                                                      |

## How to measure

Each line of a run's log, in `~/.cache/ratchet/runs`, is one try. It holds:

- `took`: the milliseconds that the model took, and that the checks took
- `replies`: one for each turn
- `ended`: `loop` or `time`, when the harness ended the turns and not the model
- `result` and `next`: what came of it, and what was done next

Change a default only for what the logs show. Write what was seen in the table.
