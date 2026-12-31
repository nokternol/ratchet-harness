## Ask

Let me add up lengths of time like 1h30m, and keep a history of the totals.

## Contract

### src/history.ts

```ts
/** Adds up lengths of time, such as "1h30m". */
export declare const total: (times: readonly string[]) => number;
/** Adds a total to the history file. */
export declare const saveTotal: (file: string, minutes: number) => void;
```

## Test language

- `aFile(text?: string): string` gives the path of a temporary file holding the text, or of no file when there is none. New: put it in the test file.

## Tests

### tests/history.spec.ts

Judges: src/history.ts

#### adds lengths of time

- Protects: the owner can trust a total.
- Given: nothing else
- Then: `expect(total(["1h30m", "30m"])).toBe(120)`
- Catches: hours read as minutes.
#### leaves a damaged history as it was

- Protects: a history that could be mended is never wiped.
- Given: `file` holds `"not a history"`, then `saveTotal` of `90`, whose error is ignored
- Then: `expect(readFileSync(file, "utf8")).toBe("not a history")`
- Catches: starting again over a damaged file.
- Passes already: nothing has touched the file.
