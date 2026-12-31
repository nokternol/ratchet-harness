import { vi } from "vitest";
import type { DeskRequest } from "../../src/hitl/hitl-types.ts";
import { openDesk } from "../../src/hitl/open-desk.ts";
import { aRepo, putFile } from "./a-repo.ts";
import { aWindow } from "./a-window.ts";

export const aDecision = {
	index: 1,
	total: 2,
	title: "Where sessions live",
	text: "Sessions move to the database.",
};

/** An open desk on a repo that holds src/a.ts, and the window it opened. */
export const aDesk = async (given: Partial<DeskRequest> = {}) => {
	const repoRoot = given.repoRoot ?? aRepo();
	if (!given.repoRoot) putFile(repoRoot, "src/a.ts", "export {};");
	const openInEditor = vi.fn(async () => {});
	let window: Awaited<ReturnType<typeof aWindow>>;
	let url = "";
	const desk = await openDesk({
		repoRoot,
		page: "<p>Decide</p>",
		files: ["src/a.ts"],
		openInEditor,
		openWindow: async (address) => {
			url = address;
			window = await aWindow(address);
		},
		...given,
	});
	if (!window) throw new Error("The window was turned away");
	return { desk, window, url, repoRoot, openInEditor };
};
