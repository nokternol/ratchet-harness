import { expect, it } from "vitest";
import type { TryRecord } from "../../src/execution/execution-types.ts";
import * as looking from "../../src/look-back/look-back.ts";
import { PASSED } from "../support/a-build.ts";
import { aModel } from "../support/a-model.ts";
import { aPacket } from "../support/a-packet.ts";
import { aSlice } from "../support/a-plan.ts";

const { needsLookBack } = looking;
const lookBack = async (...given: Parameters<typeof looking.lookBack>) =>
	(await looking.lookBack(...given)).text;

const slice = aSlice({ id: "login" });
const upFor = (reason: string) => ({ kind: "ESCALATE_TIER", reason }) as const;
const aTry = (given: Partial<TryRecord> = {}): TryRecord => ({
	tier: 0,
	sent: "Write src/login.ts",
	replies: ['{"files":[]}'],
	result: { passed: false, packet: aPacket("a", { stage: "test" }) },
	unseen: [],
	took: { model: 0, check: 0 },
	...given,
});
const failedAt = (stage: "build" | "lint" | "test", count: number) => ({
	passed: false as const,
	packet: aPacket(`${stage}${count}`, { stage, count }),
});
const outOfTries = { next: upFor("It used all its tries") };
const neverAsked = aModel();
const verdict = (cause: string) =>
	JSON.stringify({ cause, finding: "F", evidence: "Try 1", mend: "M" });

it("looks back only when a model could not finish", () => {
	expect([
		needsLookBack([aTry({ next: { kind: "RETRY_SAME_TIER" } })]),
		needsLookBack([aTry({ next: upFor("x") }), aTry({ result: PASSED })]),
		needsLookBack([aTry({ next: { kind: "ABORT", reason: "x" } })]),
	]).toEqual([false, true, true]);
});

const handIn = {
	passed: false as const,
	packet: {
		...aPacket("h"),
		items: [
			{ stage: "build" as const, file: "login", code: "HAND_IN", message: "m" },
		],
	},
};
const cutOff = '{"files":[{"path":"src/login.ts","content":"ab';

it.each<[string, Partial<TryRecord>, RegExp]>([
	["a file was never shown", { unseen: ["src/money.ts"] }, /money/],
	["no model answered", { result: { error: "503", from: "model" } }, /503/],
	["a check broke", { result: { error: "ENOENT", from: "check" } }, /broke/],
	["a reply was empty", { replies: [""], result: handIn }, /empty/],
	["a reply was cut off", { replies: [cutOff], result: handIn }, /cut off/],
])("asks no model when %s", async (_, given, words) => {
	const tries = [aTry({ ...given, next: upFor("x") })];
	expect(await lookBack(slice, tries, neverAsked)).toMatch(words);
});

it("does not blame the harness for a file that the model could open itself", async () => {
	const harder = { ...slice, complexity: "T2_INTEGRATION" as const };
	const tries = [aTry({ unseen: ["src/money.ts"], next: upFor("x") })];
	expect(await lookBack(harder, tries, aModel(verdict("model")))).toMatch(
		/the model had all it needed/,
	);
});

const refusedTests = { calls: [], notes: ['No test is called "A"'] };

it("looks back on work that failed before any try at the code", async () => {
	const judge = aModel(verdict("harness"));
	expect(await lookBack(slice, [], judge, undefined, refusedTests)).toMatch(
		/the harness is at fault/,
	);
	expect(judge.asked[0]?.user).toContain('No test is called "A"');
});

it("replays the work only when the record does not show the cause", async () => {
	const replays: string[] = [];
	const replay = async () => {
		replays.push("one");
		return { said: "model small: no answer yet", calls: [] };
	};
	const seen = { ...refusedTests, replay };
	await lookBack(slice, [], aModel(verdict("plan")), undefined, seen);
	expect(replays).toEqual([]);
	const judge = aModel(verdict("unknown"), verdict("harness"));
	const said = await lookBack(slice, [], judge, undefined, seen);
	expect(said).toMatch(/the harness is at fault/);
	expect(replays).toEqual(["one"]);
	expect(judge.asked[1]?.user).toContain("model small: no answer yet");
});

it("asks about one model though the cause is plain for another", async () => {
	const tries = [
		aTry({ result: { error: "503", from: "model" }, next: upFor("503") }),
		aTry({ tier: 1, next: { kind: "ABORT", reason: "The test is wrong" } }),
	];
	const said = await lookBack(slice, tries, aModel(verdict("plan")));
	expect(said).toMatch(/the plan or its tests are at fault[\s\S]*503/);
});

it.each<[string, TryRecord["result"][], RegExp | null]>([
	["it was nearest", [failedAt("test", 3), failedAt("test", 1)], /nearest/],
	["no test ran", [failedAt("build", 1), failedAt("build", 1)], /any test/],
	["it swung", [3, 5, 4].map((n) => failedAt("test", n)), null],
	["no reply could be used", [handIn, handIn], null],
])("tells the judge of the limit when %s", async (_, results, sign) => {
	const model = aModel(verdict("model"));
	const tries = results.map((result, i) =>
		aTry({ result, ...(i === results.length - 1 && outOfTries) }),
	);
	await lookBack(slice, tries, model);
	const seen = /A sign seen[^\n]*/.exec(model.asked[0]?.user ?? "")?.[0];
	expect(seen ?? "none").toMatch(sign ?? /^none$/);
});

it("shows a model every try when no rule explains it", async () => {
	const model = aModel(verdict("plan"));
	const tries = [
		aTry({ next: upFor("Stuck") }),
		aTry({ tier: 1, replies: ["the good answer"], result: PASSED }),
	];
	await lookBack(slice, tries, model);
	expect(model.asked[0]?.user).toMatch(
		/"try":1,"model":1[\s\S]*Write src\/login\.ts[\s\S]*Failure a[\s\S]*Stuck[\s\S]*"try":2,"model":2[\s\S]*the good answer[\s\S]*It passed/,
	);
});

it.each([aModel("nonsense"), aModel()])(
	"says so when it could not be looked back on",
	async (model) => {
		expect(await lookBack(slice, [aTry({ next: upFor("x") })], model)).toMatch(
			/login: could not be looked back on: \S/,
		);
	},
);

it("offers advice to the owner, for the model that was stuck", async () => {
	const advice = { check: "test", contains: "TZ", say: "Set the time zone" };
	const judge = aModel(
		JSON.stringify({ ...JSON.parse(verdict("model")), advice }),
	);
	const said = await lookBack(slice, [aTry(outOfTries)], judge, () => "small");
	expect(said).toContain(JSON.stringify(advice));
	expect(said).toMatch(/Show the owner.*on small in the model list/s);
});
