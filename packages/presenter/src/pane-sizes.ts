import { splitBar } from "./split-bar.ts";

interface Panes {
	readonly root: HTMLElement;
	readonly side: HTMLElement;
	readonly files: HTMLElement;
	readonly decision: HTMLElement;
	/** Shown while a size has been changed. */
	readonly putBackButton: HTMLElement;
}

/** The decision stands beside the code from this width on, as in page.css. */
const WIDE = "(min-width: 64rem)";

/** What must stay of each part, in pixels. */
const LEAST_CODE = { width: 320, height: 140 };
const LEAST_SIDE = 140;
const LEAST_DECISION = 320;
const LEAST_WORDS = 88;

/** Lays out the panes with a bar between each. Gives back what puts their sizes back to normal. */
export const paneSizes = ({
	root,
	side,
	files,
	decision,
	putBackButton,
}: Panes): (() => void) => {
	const doc = root.ownerDocument;
	const view = doc.defaultView;
	const isWide = (): boolean => view?.matchMedia?.(WIDE).matches ?? false;

	const sizes = root.style;
	const set = (name: string, pixels: number): void => {
		sizes.setProperty(name, `${pixels}px`);
		putBackButton.hidden = false;
	};
	const putBack = (): void => {
		for (const name of ["--side", "--decision-width", "--decision-height"])
			sizes.removeProperty(name);
		putBackButton.hidden = true;
	};
	putBackButton.addEventListener("click", putBack);

	const sideBar = splitBar(doc, {
		label: "Width of the file list",
		isAcross: () => true,
		paneIsFirst: true,
		size: () => side.offsetWidth,
		limits: () => {
			const taken = isWide() ? decision.offsetWidth : 0;
			const spare = root.clientWidth - taken - LEAST_CODE.width;
			return { least: LEAST_SIDE, most: Math.max(LEAST_SIDE, spare) };
		},
		resize: (pixels) => set("--side", pixels),
		putBack,
	});
	sideBar.bar.classList.add("beside-files");

	/** The title and the answers always stay in view. */
	const heights = () => {
		const reading = decision.querySelector<HTMLElement>(".reading");
		const least =
			decision.offsetHeight - (reading?.offsetHeight ?? 0) + LEAST_WORDS;
		const spare = root.clientHeight - LEAST_CODE.height;
		return { least, most: Math.max(least, spare) };
	};
	const widths = () => {
		const spare = root.clientWidth - side.offsetWidth - LEAST_CODE.width;
		return { least: LEAST_DECISION, most: Math.max(LEAST_DECISION, spare) };
	};
	const decisionBar = splitBar(doc, {
		label: "Size of the decision",
		isAcross: isWide,
		paneIsFirst: false,
		size: () => (isWide() ? decision.offsetWidth : decision.offsetHeight),
		limits: () => (isWide() ? widths() : heights()),
		resize: (pixels) =>
			set(isWide() ? "--decision-width" : "--decision-height", pixels),
		putBack,
	});
	decisionBar.bar.classList.add("beside-decision");

	root.append(side, sideBar.bar, files, decisionBar.bar, decision);
	/** A size that fitted the old window may hide the answers in the new one. */
	view?.addEventListener("resize", () => {
		putBack();
		decisionBar.refresh();
	});
	return putBack;
};
