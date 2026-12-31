import type { FoundName, NameFinder } from "./page-types.ts";

interface Ask {
	/** Looks for a name in the whole project. */
	readonly find: (name: string) => void;
	readonly open: (path: string, line: number) => void;
}

/** The harness looks for nothing longer. */
const LONGEST_NAME = 100;

/** A box to look up a name, and the places that hold it. */
export const nameFinder = (root: HTMLElement, ask: Ask): NameFinder => {
	const doc = root.ownerDocument;
	const box = doc.createElement("input");
	box.type = "search";
	const label = doc.createElement("label");
	label.append("Find a name", box);
	const hint = doc.createElement("p");
	hint.className = "hint";
	hint.textContent = "Or click any name in the code.";
	const results = doc.createElement("div");
	results.setAttribute("aria-live", "polite");
	root.append(label, hint, results);
	let wanted = "";

	const look = (words: string): void => {
		const name = words.slice(0, LONGEST_NAME);
		wanted = name;
		box.value = name;
		results.textContent = `Looking for ${name}`;
		ask.find(name);
	};

	box.addEventListener("keydown", (event) => {
		if (event.key !== "Enter" || event.isComposing) return;
		event.preventDefault();
		const name = box.value.trim();
		if (name) look(name);
	});
	box.addEventListener("input", () => {
		if (box.value) return;
		wanted = "";
		results.replaceChildren();
	});

	const group = (title: string, places: FoundName["places"]): HTMLElement[] => {
		if (places.length === 0) return [];
		const heading = doc.createElement("h2");
		heading.textContent = title;
		const list = doc.createElement("ul");
		for (const { path, line, text } of places) {
			const button = doc.createElement("button");
			button.type = "button";
			const code = doc.createElement("code");
			code.textContent = text;
			button.append(`${path}:${line}`, code);
			button.addEventListener("click", () => ask.open(path, line));
			const item = doc.createElement("li");
			item.append(button);
			list.append(item);
		}
		return [heading, list];
	};

	return {
		look,
		show: ({ name, places, more, problem }) => {
			/** A slow answer to an earlier search. */
			if (name !== wanted) return;
			if (problem !== undefined || places.length === 0) {
				results.textContent = problem ?? `Nothing in the project holds ${name}`;
				return;
			}
			results.replaceChildren(
				...group(
					"Looks declared here",
					places.filter((one) => one.declares),
				),
				...group(
					"Used here",
					places.filter((one) => !one.declares),
				),
				...(more > 0 ? [`and ${more} more places`] : []),
			);
		},
	};
};
