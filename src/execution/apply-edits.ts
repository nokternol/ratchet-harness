export interface Edit {
	readonly find: string;
	readonly replace: string;
}

export type Edited =
	| { readonly ok: true; readonly text: string }
	| { readonly ok: false; readonly reason: string };

/** The most of a piece of text that is said back to a model. */
const MOST_SAID = 80;

/** Makes each change in turn. What it finds must be there once, as a guess at which one was meant could change the wrong place. */
export const applyEdits = (text: string, edits: readonly Edit[]): Edited => {
	let now = text;
	for (const { find, replace } of edits) {
		const times = find === "" ? 0 : now.split(find).length - 1;
		if (times !== 1) {
			const said = JSON.stringify(find.slice(0, MOST_SAID));
			return {
				ok: false,
				reason: `"find" must be there exactly once, and is there ${times} times: ${said}`,
			};
		}
		const at = now.indexOf(find);
		now = now.slice(0, at) + replace + now.slice(at + find.length);
	}
	return { ok: true, text: now };
};
