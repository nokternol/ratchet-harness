import { expect, it, vi } from "vitest";
import { ratchet } from "../../src/cli/ratchet.ts";
import { aPlanningDesk } from "../support/a-planning-desk.ts";

it("opens a window, drives it, and ends when it is shut", async () => {
	const { place, desk, say, said } = await aPlanningDesk({
		decides: ["No"],
	});
	const run = (...words: string[]) =>
		ratchet(["window", ...words], place, say, () => desk);
	const open = run("open");
	await vi.waitFor(() => expect(said).toEqual(["open"]));
	const answer = await run("decide", "Limit", "Keep 100?");
	await run("shut");
	expect([answer, await open]).toEqual([
		{ exitCode: 0, text: "reply: No" },
		{ exitCode: 0, text: "The window is closed" },
	]);
});

it("says so when no window is open", async () => {
	const { place, say, desk } = await aPlanningDesk();
	const ending = await ratchet(["window", "shut"], place, say, () => desk);
	expect(ending).toEqual({
		exitCode: 2,
		text: "No window is open. Run: ratchet window open",
	});
});
