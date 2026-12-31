export interface WorkingView {
	readonly element: HTMLElement;
	/** Begins again, with the words that the work is about. */
	start(title: string, words: string): void;
	/** Adds what has just happened. */
	add(step: string): void;
}

/** The time of day, as their computer writes it. */
export const nowAt = (now: Date): string =>
	now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** What they see between their answer and the next thing for them: their own words, and each step as it happens. */
export const workingView = (doc: Document, time: () => string): WorkingView => {
	const element = doc.createElement("div");
	element.className = "working";
	const title = doc.createElement("h1");
	const words = doc.createElement("blockquote");
	const steps = doc.createElement("ol");
	steps.className = "steps";
	steps.setAttribute("role", "log");
	const hint = doc.createElement("p");
	hint.className = "hint";
	hint.textContent =
		"This window shows what changes when your agent is done. If nothing happens for a few minutes, tell your agent to carry on.";
	element.append(title, words, steps, hint);
	return {
		element,
		start: (heading, about) => {
			title.textContent = heading;
			words.textContent = about;
			words.hidden = about === "";
			steps.replaceChildren();
		},
		add: (step) => {
			const item = doc.createElement("li");
			const at = doc.createElement("time");
			at.textContent = time();
			item.append(at, step);
			steps.append(item);
		},
	};
};
