import { writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { toolRunner } from "../../src/gates/index.ts";
import { commitNamed, findLines, textAt } from "../../src/git/index.ts";
import { drivenDesk } from "../../src/hitl/driven-desk.ts";
import { tellWindow } from "../../src/hitl/driver-line.ts";
import { aRepo, putFile } from "../support/a-repo.ts";
import { aWindow } from "../support/a-window.ts";

vi.mock("../../src/git/index.ts");

/** What src/a.ts held at the last commit. */
const LAST = "one\ntwo\nthree\n";
const asked = ["decide", "Limit", "Keep 100. Old ones go."];

/** A window on a project with one commit, driven from outside as another program would. */
const driving = async (socketPath = join(aRepo(), "w.sock")) => {
	const repoRoot = aRepo();
	putFile(repoRoot, "src/a.ts", LAST);
	vi.mocked(commitNamed).mockImplementation(async (_run, _root, name) =>
		name === "HEAD" ? "abc" : undefined,
	);
	vi.mocked(textAt).mockImplementation(async (_run, _root, _commit, path) =>
		path === "src/a.ts" ? LAST : undefined,
	);
	let window: Awaited<ReturnType<typeof aWindow>>;
	const request = {
		repoRoot,
		page: "",
		files: [],
		socketPath,
		runTool: toolRunner(10_000),
		openInEditor: async () => {},
		openWindow: async (url: string) => {
			window = await aWindow(url);
		},
	};
	const desk = await drivenDesk(request);
	if (!window) throw new Error("The window was turned away");
	const tell = (...words: string[]) => tellWindow(socketPath, words);
	return { desk, window, repoRoot, socketPath, tell, request };
};

it("shows a file with its lines marked", async () => {
	const { window, tell } = await driving();
	await tell("file", "src/a.ts:2-3");
	expect((await window.hears(2))[1]).toEqual({
		type: "OPEN_FILE",
		path: "src/a.ts",
		content: "one\ntwo\nthree\n",
		highlight: { fromLine: 2, toLine: 3 },
	});
});

it("shows what changed since the last commit", async () => {
	const { window, repoRoot, tell } = await driving();
	putFile(repoRoot, "src/a.ts", "one\n");
	await tell("diff", "src/a.ts");
	expect((await window.hears(2))[1]).toEqual({
		type: "SHOW_DIFF",
		path: "src/a.ts",
		before: "one\ntwo\nthree\n",
		after: "one\n",
	});
});

it("shows a new file as all new", async () => {
	const { window, repoRoot, tell } = await driving();
	putFile(repoRoot, "src/b.ts", "new\n");
	await tell("diff", "src/b.ts");
	expect((await window.hears(2))[1]).toMatchObject({ before: "" });
});

it("shows words, and takes a tab away", async () => {
	const { window, tell } = await driving();
	await tell("say", "Because it is cheap");
	await tell("close", "Answer");
	expect((await window.hears(3)).slice(1)).toEqual([
		{ type: "OPEN_FILE", path: "Answer", content: "Because it is cheap" },
		{ type: "CLOSE_TAB", path: "Answer" },
	]);
});

it.each([
	[{ action: "approve" }, "approve"],
	[{ action: "reply", text: "Why?" }, "reply: Why?"],
])("gives the owner's answer: %j", async (said, text) => {
	const { window, tell } = await driving();
	const answer = tell(...asked, "2/3");
	await window.isAsked(1);
	window.says({ type: "DECIDE", ...said });
	expect(await answer).toEqual({ ok: true, text });
});

it("can show more while a decision waits", async () => {
	const { window, tell } = await driving();
	const answer = tell(...asked);
	await window.isAsked(1);
	await tell("say", "One more thing");
	window.says({ type: "DECIDE", action: "reply", text: "No" });
	expect(await answer).toEqual({ ok: true, text: "reply: No" });
});

it.each([
	[["file", "src/a.ts:2-9"], "src/a.ts has lines 1 to 3"],
	[["file", "../secret"], /./],
	[["diff", "src/a.ts", "nowhere"], "There is no commit nowhere"],
	[["diff", "src/a.ts", "--output=x"], "There is no commit --output=x"],
	[["decide", "Limit"], /^Use:/],
	[["approve"], /^Use:/],
])("refuses %j and stays open", async (words, why) => {
	const { tell } = await driving();
	const refused = await tell(...words);
	expect([refused, (await tell("say", "Still here"))?.ok]).toEqual([
		{ ok: false, text: expect.stringMatching(why) },
		true,
	]);
});

it("says closed to a driver whose window is shut", async () => {
	const { window, tell } = await driving();
	const answer = tell(...asked);
	await window.isAsked(1);
	await tell("shut");
	expect(await answer).toEqual({ ok: true, text: "closed" });
});

it("cannot be reached once it is shut", async () => {
	const { tell } = await driving();
	await tell("shut");
	expect(await tell("say", "Hello")).toBeUndefined();
});

it("allows one window for a project", async () => {
	const { request } = await driving();
	await expect(drivenDesk(request)).rejects.toThrow("open for this project");
});

it("takes over from a harness that was killed", async () => {
	const socketPath = join(aRepo(), "w.sock");
	writeFileSync(socketPath, "");
	const { tell } = await driving(socketPath);
	expect((await tell("say", "Hello"))?.ok).toBe(true);
});

it("keeps the owner's answer for a driver that was stopped", async () => {
	const { window, socketPath, tell } = await driving();
	const stopped = createConnection(socketPath);
	stopped.write(`${JSON.stringify(asked)}\n`);
	await window.isAsked(1);
	stopped.destroy();
	/** By the time this is answered, the desk knows that the other has gone. */
	await tell("close", "Answer");
	window.says({ type: "DECIDE", action: "reply", text: "No" });
	expect(await tell(...asked)).toEqual({ ok: true, text: "reply: No" });
});

/** A decision about a plan, answered after the driver that asked had gone. */
const answeredUnheard = async (
	answer: Parameters<Awaited<ReturnType<typeof driving>>["window"]["says"]>[0],
) => {
	const { window, socketPath, tell } = await driving();
	const stopped = createConnection(socketPath);
	const ask = (version: string) => [...asked, "1/1", "times", version];
	stopped.write(`${JSON.stringify(ask("old"))}\n`);
	await window.isAsked(1);
	stopped.destroy();
	await tell("close", "Answer");
	window.says(answer);
	return { window, asks: (version: string) => tell(...ask(version)) };
};

it("never takes agreement to one version of a plan for another", async () => {
	const { window, asks } = await answeredUnheard({
		type: "DECIDE",
		action: "approve",
	});
	const second = asks("new");
	await window.isAsked(2);
	window.says({ type: "DECIDE", action: "reply", text: "Not this" });
	expect(await second).toEqual({ ok: true, text: "reply: Not this" });
});

it("sends what was said, and the code, beside the decision", async () => {
	const { window, tell } = await driving();
	const beside = {
		talk: [{ from: "agent", text: "I changed it", isNew: true }],
		shows: [{ path: "src/a.ts", fromLine: 1, toLine: 2 }],
	};
	void tell(...asked, "1/1", "plan", "v1", JSON.stringify(beside));
	await window.isAsked(1);
	expect((await window.hears(2)).at(-1)).toMatchObject(beside);
});

it("never takes agreement to a question for the same one with more said", async () => {
	const { window, tell, socketPath } = await driving();
	const said = (text: string) =>
		JSON.stringify({ talk: [{ from: "agent", text }] });
	const line = createConnection(socketPath);
	line.write(
		`${JSON.stringify([...asked, "1/1", "plan", "v1", said("First")])}\n`,
	);
	await window.isAsked(1);
	line.destroy();
	window.says({ type: "DECIDE", action: "approve" });
	const again = tell(...asked, "1/1", "plan", "v1", said("Second"));
	await window.isAsked(2);
	window.says({ type: "DECIDE", action: "reply", text: "No" });
	expect(await again).toEqual({ ok: true, text: "reply: No" });
});

it("still passes on their words when the plan has changed since", async () => {
	const { asks } = await answeredUnheard({
		type: "DECIDE",
		action: "reply",
		text: "No",
	});
	expect(await asks("new")).toEqual({ ok: true, text: "reply: No" });
});

it("asks afresh once an answer was heard", async () => {
	const { window, tell } = await driving();
	const first = tell(...asked);
	await window.isAsked(1);
	window.says({ type: "DECIDE", action: "reply", text: "No" });
	await first;
	const second = tell(...asked);
	await window.isAsked(2);
	window.says({ type: "DECIDE", action: "approve" });
	expect(await second).toEqual({ ok: true, text: "approve" });
});

it("refuses words for a decision that is no longer waiting", async () => {
	const { window, tell } = await driving();
	const answer = tell(...asked);
	await window.isAsked(1);
	const inTime = await tell("say", "Because", "Limit");
	window.says({ type: "DECIDE", action: "approve" });
	await answer;
	const late = await tell("say", "Because", "Limit");
	expect([inTime?.ok, late?.ok]).toEqual([true, false]);
});

it("lets go of a driver that never asks for anything", async () => {
	const { desk, socketPath } = await driving();
	const mute = createConnection(socketPath);
	await new Promise((resolve) => mute.once("connect", resolve));
	const letGo = new Promise((resolve) => mute.once("close", resolve));
	await desk.shut();
	await expect(letGo).resolves.toBe(false);
});

it("takes a question off the window for its own plan only", async () => {
	const { tell, window } = await driving();
	const waiting = tell(...asked, "1/1", "a");
	await window.isAsked(1);
	expect(await tell("withdraw", "b", "Heard")).toEqual({ ok: true, text: "" });
	expect(await tell("withdraw", "a", "Heard")).toEqual({
		ok: true,
		text: "Limit",
	});
	expect(await waiting).toEqual({ ok: true, text: "replaced" });
	window.says({ type: "DECIDE", action: "approve" });
	expect((await window.hears(3)).at(-1)).toEqual({
		type: "WITHDRAW",
		text: "Heard",
	});
});

it("finds a name for the owner, and opens a place at its line", async () => {
	const { window } = await driving();
	const found = { path: "src/a.ts", line: 2, text: "two" };
	vi.mocked(findLines).mockResolvedValue([found]);
	window.says({ type: "FIND_NAME", name: "two" });
	expect((await window.hears(2))[1]).toEqual({
		...{ type: "SHOW_NAME", name: "two", more: 0 },
		places: [{ path: "src/a.ts", line: 2, text: "two", declares: false }],
	});
	window.says({ type: "REQUEST_FILE", path: "src/a.ts", line: 2 });
	expect((await window.hears(3))[2]).toMatchObject({
		highlight: { fromLine: 2, toLine: 2 },
		asked: true,
	});
});
