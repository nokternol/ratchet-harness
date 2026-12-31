/** The sizes in pixels that a pane may have. */
interface Limits {
	readonly least: number;
	readonly most: number;
}

interface Split {
	/** What the bar sizes, for people who cannot see it. */
	readonly label: string;
	/** Whether the bar now moves across the window, and not up and down. */
	readonly isAcross: () => boolean;
	/** Whether the pane is before the bar, and so grows as the bar moves on. */
	readonly paneIsFirst: boolean;
	readonly size: () => number;
	readonly limits: () => Limits;
	readonly resize: (pixels: number) => void;
	readonly putBack: () => void;
}

export interface SplitBar {
	readonly bar: HTMLElement;
	/** Says which way it moves, after the layout has changed. */
	refresh(): void;
}

const KEY_STEP = 40;

/** The size that a pane gets when its bar has moved this far. */
export const sizeAfter = (
	start: number,
	moved: number,
	{ least, most }: Limits,
): number => Math.round(Math.max(least, Math.min(most, start + moved)));

/** A line between two panes that can be dragged, or moved with the arrow keys. A double click or Enter puts it back. */
export const splitBar = (doc: Document, split: Split): SplitBar => {
	const bar = doc.createElement("div");
	bar.className = "bar";
	bar.tabIndex = 0;
	bar.title = "Drag to resize. Double click to put back.";
	bar.setAttribute("role", "separator");
	bar.setAttribute("aria-label", split.label);

	const refresh = (): void => {
		const across = split.isAcross();
		bar.setAttribute("aria-orientation", across ? "vertical" : "horizontal");
	};
	refresh();

	const move = (from: number, by: number): void =>
		split.resize(sizeAfter(from, split.paneIsFirst ? by : -by, split.limits()));

	let drag: { readonly at: number; readonly size: number } | undefined;
	const placeOf = (event: MouseEvent): number =>
		split.isAcross() ? event.clientX : event.clientY;
	const letGo = (): void => {
		drag = undefined;
	};
	bar.addEventListener("pointerdown", (event) => {
		if (event.button !== 0) return;
		bar.setPointerCapture?.(event.pointerId);
		drag = { at: placeOf(event), size: split.size() };
	});
	bar.addEventListener("pointermove", (event) => {
		if (drag) move(drag.size, placeOf(event) - drag.at);
	});
	bar.addEventListener("pointerup", letGo);
	bar.addEventListener("pointercancel", letGo);
	bar.addEventListener("dblclick", split.putBack);

	bar.addEventListener("keydown", (event) => {
		const [back, on] = split.isAcross()
			? ["ArrowLeft", "ArrowRight"]
			: ["ArrowUp", "ArrowDown"];
		if (event.key === back) move(split.size(), -KEY_STEP);
		else if (event.key === on) move(split.size(), KEY_STEP);
		else if (event.key === "Enter") split.putBack();
		else return;
		event.preventDefault();
	});
	return { bar, refresh };
};
