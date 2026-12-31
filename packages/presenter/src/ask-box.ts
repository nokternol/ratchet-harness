interface Hear {
	readonly send: (question: string) => void;
	readonly cancel: () => void;
}

const makeButton = (
	doc: Document,
	label: string,
	onClick: () => void,
): HTMLButtonElement => {
	const button = doc.createElement("button");
	button.type = "button";
	button.textContent = label;
	button.addEventListener("click", onClick);
	return button;
};

/** Opens a box to type a reply in. What it gives back takes the box away, and says what was typed. */
export const askBox = (root: HTMLElement, hear: Hear): (() => string) => {
	const doc = root.ownerDocument;
	const box = doc.createElement("div");
	const area = doc.createElement("textarea");
	area.rows = 3;
	const label = doc.createElement("label");
	label.append("Your reply", area);

	const close = () => {
		box.remove();
		return area.value;
	};

	const submit = () => {
		const question = area.value.trim();
		if (!question) return;
		close();
		hear.send(question);
	};

	const abort = () => {
		close();
		hear.cancel();
	};

	area.addEventListener("keydown", (event) => {
		if (event.key === "Escape") {
			event.preventDefault();
			abort();
			return;
		}
		if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
			event.preventDefault();
			submit();
		}
	});

	box.append(
		label,
		makeButton(doc, "Send", submit),
		makeButton(doc, "Cancel", abort),
	);
	root.append(box);
	area.focus();
	return close;
};
