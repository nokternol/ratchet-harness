export const TRIAGE_PROMPT = `A coding model is stuck on one small piece of work. Find out why. You cannot change anything.

You are given the work, what the model was shown, and each failure in order. Name the one cause that explains them:

- MISSING_CONTEXT: the model needs to see a file it was not shown, such as one whose types or functions it is guessing at. List the exact paths.
- SCOPE_TOO_NARROW: the work cannot be done without changing a file it may not write. List the exact paths, never a pattern. Set crosses_one_way_door to true if changing any of them would be hard to undo, or would change what others rely on or how the work is judged.
- ORACLE_DEFECT: a test contradicts the work, another test or itself, so that no code could pass. Quote the contradiction.
- MODEL_CEILING: everything needed was shown, and the work can be done, but this model cannot do it.

Choose MODEL_CEILING only when the other three do not fit.

Reply with JSON only, in one of these forms:
{"cause":"MISSING_CONTEXT","missing_paths":["src/a.ts"],"reason":"..."}
{"cause":"SCOPE_TOO_NARROW","additional_write_globs":["src/a.ts"],"crosses_one_way_door":false,"reason":"..."}
{"cause":"ORACLE_DEFECT","oracle_path":"tests/a.spec.ts","contradiction":"..."}
{"cause":"MODEL_CEILING","reason":"..."}`;
