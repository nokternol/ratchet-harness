import { expect, it } from "vitest";
import { readPlan } from "../../src/compiler/index.ts";
import { readDraft, saveDraft } from "../../src/planning/index.ts";
import {
	aChoice,
	aPlanFile,
	aPlanningDesk,
} from "../support/a-planning-desk.ts";

type Telling = Parameters<typeof aPlanningDesk>[0];
const planFile = aPlanFile({ decisions: aChoice("Limit") });

const reviewed = async (telling: Telling = {}) => {
	const desk = await aPlanningDesk({ planFile, ...telling });
	await desk.reviewed();
	return {
		...desk,
		next: (...answer: string[]) => desk.runs("next", "time-totals", ...answer),
		hears: (...words: string[]) => desk.runs("heard", "time-totals", ...words),
		draft: () => readDraft(desk.repoRoot, "time-totals"),
	};
};

it("takes an answer from the chat while the window waits, and agrees nothing", async () => {
	let isUp = () => {};
	const up = new Promise<void>((resolve) => {
		isUp = resolve;
	});
	const desk = await reviewed({ decides: ["wait"], onShown: () => isUp() });
	const waiting = desk.next();
	await up;
	const { text } = await desk.hears("Why 100?");
	expect(text).toContain('The owner says about "Limit":\n\nWhy 100?');
	expect((await waiting).text).toContain("ratchet heard");
	expect(desk.draft()).toMatchObject({
		agreed: [],
		owed: { title: "Limit", text: "Why 100?" },
	});
	expect(readPlan(desk.repoRoot, "time-totals").ok).toBe(false);
});

it("keeps the window open once they have answered in the chat", async () => {
	let isUp = () => {};
	const up = new Promise<void>((resolve) => {
		isUp = resolve;
	});
	const desk = await reviewed({ decides: ["wait"], onShown: () => isUp() });
	const waiting = desk.next();
	await up;
	await desk.hears("Why 100?");
	await waiting;
	expect((await desk.runs("window", "shut")).text).toBe("shut");
	expect(desk.steps).toContain("You said in the chat: Why 100?");
});

it("asks for an answer to what they said before it opens the window again", async () => {
	const desk = await reviewed();
	await desk.hears("Why 100?");
	expect((await desk.next()).text).toContain("Why 100?");
	expect(desk.windows()).toBe(0);
	await desk.next("Because it is quick");
	expect(desk.saw.join()).toContain("owner: Why 100?");
	expect(desk.saw.join()).toContain("agent, new: Because it is quick");
});

it("keeps both when they speak twice", async () => {
	const desk = await reviewed();
	await desk.hears("Why 100?");
	expect((await desk.hears("Or 50?")).text).toMatch(/Why 100\?[\s\S]*Or 50\?/);
});

it("does not take yes for the owner's own click", async () => {
	const desk = await reviewed();
	const { text } = await desk.hears("Yes, build it");
	expect(text).toContain("the Agree button in the window is what records it");
	expect(desk.draft().agreed).toEqual([]);
});

it("says what to do with words that come before anything is asked", async () => {
	const desk = await aPlanningDesk({ planFile });
	expect(await desk.runs("heard", "time-totals", "Wait")).toEqual({
		exitCode: 2,
		text: expect.stringContaining("Nothing in time-totals waits"),
	});
});

it("does not let a click cross what they said in the chat before the question was up", async () => {
	const desk = await reviewed({
		onShown: () => {
			const draft = desk.draft();
			saveDraft(desk.repoRoot, "time-totals", {
				...draft,
				owed: { title: "Limit", text: "Not so fast" },
			});
		},
	});
	expect((await desk.next()).text).toContain("Not so fast");
	expect(desk.draft().agreed).toEqual([]);
});

it("does not take words for a plan that is being cut, which would lose them", async () => {
	const desk = await reviewed();
	saveDraft(desk.repoRoot, "time-totals", {
		...desk.draft(),
		approved: planFile,
	});
	expect(await desk.hears("Wait")).toEqual({
		exitCode: 2,
		text: expect.stringContaining("approved time-totals already"),
	});
});
