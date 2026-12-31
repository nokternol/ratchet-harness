interface Hear {
	readonly send: (words: string) => void;
	/** What is typed has changed. */
	readonly change: () => void;
}

export interface ReplyBox {
	readonly element: HTMLElement;
	/** What is typed, without the space around it. */
	words(): string;
	clear(): void;
	/** Puts the cursor in the box, after these words if there are any. */
	start(words?: string): void;
}

/** A box to ask, steer or disagree in. It is always open, so talking is as easy as agreeing. */
export const replyBox = (doc: Document, hear: Hear): ReplyBox => {
	const element = doc.createElement("div");
	element.className = "reply";
	const area = doc.createElement("textarea");
	area.rows = 2;
	area.placeholder = "Ask, disagree or steer";
	area.setAttribute("aria-keyshortcuts", "r");
	const label = doc.createElement("label");
	label.append("Your reply", area);
	const sendButton = doc.createElement("button");
	sendButton.type = "button";
	sendButton.textContent = "Send reply";
	element.append(label, sendButton);

	const words = (): string => area.value.trim();
	const clear = (): void => {
		area.value = "";
		area.blur();
	};
	const submit = (): void => {
		const typed = words();
		if (!typed) {
			area.focus();
			return;
		}
		clear();
		hear.send(typed);
	};

	sendButton.addEventListener("click", submit);
	area.addEventListener("input", hear.change);
	area.addEventListener("keydown", (event) => {
		if (event.key === "Escape") {
			event.preventDefault();
			area.blur();
		} else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
			event.preventDefault();
			submit();
		}
	});
	return {
		element,
		words,
		clear,
		start: (given) => {
			if (given) area.value = [area.value, given].filter(Boolean).join("\n");
			area.focus();
		},
	};
};
