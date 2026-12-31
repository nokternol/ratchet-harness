import { basename, join } from "node:path";
import { expect, it, vi } from "vitest";
import { openDesk } from "../../src/hitl/open-desk.ts";
import { aDecision, aDesk } from "../support/a-desk.ts";
import { aRepo } from "../support/a-repo.ts";

const file = { type: "OPEN_FILE", path: "src/a.ts", content: "x" } as const;

it("shows the files, then each thing as it is shown", async () => {
	const { desk, window, repoRoot } = await aDesk();
	desk.show(file);
	void desk.decide(aDecision);
	expect(await window.hears(3)).toEqual([
		{ type: "SET_TREE", rootName: basename(repoRoot), files: ["src/a.ts"] },
		file,
		{ type: "SET_DECISION", id: 1, ...aDecision },
	]);
});

it.each([
	{ action: "approve" },
	{ action: "reply", text: "No" },
	{ action: "reply", text: "Why now?" },
])("gives back $action", async (said) => {
	const { desk, window } = await aDesk();
	const answer = desk.decide(aDecision);
	window.says({ type: "DECIDE", id: 1, ...said });
	expect(await answer).toEqual(said);
});

it("takes a second decision in the same window", async () => {
	const { desk, window } = await aDesk();
	const first = desk.decide(aDecision);
	window.says({ type: "DECIDE", id: 1, action: "approve" });
	await first;
	const second = desk.decide({ ...aDecision, index: 2 });
	window.says({ type: "DECIDE", id: 2, action: "reply", text: "No" });
	expect(await second).toEqual({ action: "reply", text: "No" });
});

it("does not keep a late answer for the next decision", async () => {
	const { desk, window } = await aDesk();
	const first = desk.decide(aDecision);
	window.says({ type: "DECIDE", id: 1, action: "reply", text: "No" });
	window.says({ type: "DECIDE", id: 1, action: "approve" });
	await first;
	window.says({ type: "REQUEST_FILE", path: "src/a.ts" });
	await window.hears(3);
	const second = desk.decide(aDecision);
	window.says({ type: "DECIDE", id: 2, action: "reply", text: "No" });
	expect(await second).toEqual({ action: "reply", text: "No" });
});

it("puts a new decision in place of one that waits", async () => {
	const { desk } = await aDesk();
	const first = desk.decide(aDecision);
	void desk.decide({ ...aDecision, title: "Other" });
	expect([await first, desk.waitingFor()]).toEqual([
		{ action: "replaced" },
		"Other",
	]);
});

it("does not take a click on a replaced decision for the new one", async () => {
	const { desk, window } = await aDesk();
	void desk.decide(aDecision);
	const second = desk.decide({ ...aDecision, title: "Other" });
	await window.isAsked(2);
	window.says({ type: "DECIDE", id: 1, action: "approve" });
	window.says({ type: "DECIDE", id: 2, action: "reply", text: "No" });
	expect(await second).toEqual({ action: "reply", text: "No" });
});

it("does not take a closed window for approval", async () => {
	const { desk, window } = await aDesk();
	const answer = desk.decide(aDecision);
	window.leaves();
	expect(await answer).toEqual({ action: "closed" });
});

it("gives closed for a decision asked after the window went", async () => {
	const { desk, window } = await aDesk();
	window.leaves();
	await desk.gone;
	expect(await desk.decide(aDecision)).toEqual({ action: "closed" });
});

it("takes a garbled connection for a closed window", async () => {
	const { desk, window } = await aDesk();
	const answer = desk.decide(aDecision);
	window.saysGarbage();
	expect(await answer).toEqual({ action: "closed" });
});

it.each([
	["broken text", "approve"],
	["a question with no words", '{"type":"DECIDE","id":1,"action":"reply"}'],
	["a blank question", '{"type":"DECIDE","id":1,"action":"reply","text":" "}'],
])("waits for a clear answer after %s", async (_, text) => {
	const { desk, window } = await aDesk();
	const answer = desk.decide(aDecision);
	window.saysText(text);
	window.says({ type: "DECIDE", id: 1, action: "reply", text: "No" });
	expect(await answer).toEqual({ action: "reply", text: "No" });
});

it("tells the window to shut", async () => {
	const { desk, window } = await aDesk();
	await desk.shut();
	expect((await window.hears(2)).at(-1)).toEqual({ type: "SHUTDOWN" });
});

it("has closed its server once it is shut", async () => {
	const { desk, url } = await aDesk();
	await desk.shut();
	await expect(fetch(url)).rejects.toThrow();
});

it("sends a file the window asks for", async () => {
	const { window } = await aDesk();
	window.says({ type: "REQUEST_FILE", path: "src/a.ts" });
	expect((await window.hears(2)).at(-1)).toEqual({
		type: "OPEN_FILE",
		path: "src/a.ts",
		content: "export {};",
		asked: true,
	});
});

it.each(["../secret.txt", "/etc/hostname", "src/lost.ts", ".env"])(
	"says why it cannot show %s, and sends none of it",
	async (path) => {
		const { window } = await aDesk();
		window.says({ type: "REQUEST_FILE", path });
		expect((await window.hears(2))[1]).toEqual({
			type: "OPEN_FILE",
			path,
			content: "",
			asked: true,
			problem: expect.stringContaining(path),
		});
	},
);

it("marks all the lines that the window asks for", async () => {
	const { window } = await aDesk();
	window.says({ type: "REQUEST_FILE", path: "src/a.ts", line: 2, toLine: 5 });
	expect((await window.hears(2))[1]).toMatchObject({
		highlight: { fromLine: 2, toLine: 5 },
	});
});

it("opens a file of the repo in the owner's editor", async () => {
	const { window, repoRoot, openInEditor } = await aDesk();
	window.says({ type: "OPEN_IN_EDITOR", path: "src/a.ts", line: 3 });
	await vi.waitFor(() =>
		expect(openInEditor).toHaveBeenCalledWith(join(repoRoot, "src/a.ts"), 3),
	);
});

it.each(["../secret.txt", "Your questions"])(
	"opens nothing in the editor for %s",
	async (path) => {
		const { desk, window, openInEditor } = await aDesk();
		const answer = desk.decide(aDecision);
		window.says({ type: "OPEN_IN_EDITOR", path });
		window.says({ type: "DECIDE", id: 1, action: "approve" });
		await answer;
		expect(openInEditor).not.toHaveBeenCalled();
	},
);

it("carries on when the editor will not open", async () => {
	const { desk, window } = await aDesk({
		openInEditor: () => Promise.reject(new Error("no editor")),
	});
	const answer = desk.decide(aDecision);
	window.says({ type: "OPEN_IN_EDITOR", path: "src/a.ts" });
	window.says({ type: "DECIDE", id: 1, action: "approve" });
	expect(await answer).toEqual({ action: "approve" });
});

const unseen = () => ({ repoRoot: aRepo(), page: "", files: [] });
const openInEditor = async () => {};

it("fails when no window can be opened", async () => {
	const openWindow = () => Promise.reject(new Error("no browser"));
	await expect(
		openDesk({ ...unseen(), openInEditor, openWindow }),
	).rejects.toThrow("no browser");
});

it("fails when the window never appears", async () => {
	const openWindow = async () => {};
	await expect(
		openDesk({ ...unseen(), openInEditor, openWindow, appearsWithinMs: 20 }),
	).rejects.toThrow("did not appear");
});
