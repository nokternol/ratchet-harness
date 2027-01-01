import { expect, it } from "vitest";
import { buildSlice } from "../../src/execution/build-slice.ts";
import type { TryRecord } from "../../src/execution/execution-types.ts";
import { TimedOutError } from "../../src/gates/broken-tool.ts";
import { aBuild, FAILED, PASSED } from "../support/a-build.ts";
import { aModel } from "../support/a-model.ts";

const triesOf = async (
	telling: Parameters<typeof aBuild>[0],
	replies = [""],
) => {
	const { build } = aBuild(telling);
	const tries: TryRecord[] = [];
	const outcome = await buildSlice({
		...build,
		models: build.models.map(() => aModel(...replies)),
		onTry: (record) => tries.push(record),
	});
	return { tries, outcome };
};

it("keeps what each try was sent, replied and led to", async () => {
	const { tries } = await triesOf(
		{ checks: [FAILED("start"), FAILED("a"), PASSED] },
		["one", "two"],
	);
	expect(tries).toMatchObject([
		{
			tier: 0,
			sent: expect.stringContaining("the old code"),
			replies: ["one"],
			result: FAILED("a"),
			next: { kind: "RETRY_SAME_TIER" },
		},
		{ replies: ["two"], result: PASSED },
	]);
});

it("tells every model what was agreed, on every try", async () => {
	const { build } = aBuild({
		checks: [FAILED("start"), FAILED("a"), FAILED("b"), PASSED],
		models: ["home", "strong"],
		tries: 2,
	});
	const sent: string[] = [];
	await buildSlice({
		...build,
		agreed: new Map([["src/login.ts", "Three wrong tries lock the door"]]),
		onTry: (record) => sent.push(record.sent),
	});
	expect(
		sent.map((one) => one.split("Three wrong tries lock the door").length - 1),
	).toEqual([1, 1, 1]);
});

it("notes a file that a failure names and the model was not sent", async () => {
	const failure = FAILED("a");
	if (failure.passed) throw new Error("It must fail");
	const [item] = failure.packet.items;
	if (!item) throw new Error("It must name a file");
	const packet = {
		...failure.packet,
		items: [item, { ...item, file: "src/money.ts" }, { ...item, file: "gone" }],
	};
	const { tries } = await triesOf(
		{
			checks: [FAILED("start"), { passed: false, packet }, PASSED],
		},
		["one", "two"],
	);
	expect(tries[0]?.unseen).toEqual(["src/money.ts"]);
});

it("moves up when a model gives no answer", async () => {
	const { tries, outcome } = await triesOf({
		checks: [FAILED("start"), FAILED("a"), PASSED],
		models: ["home", "strong"],
	});
	expect(outcome).toMatchObject({ status: "PASSED" });
	expect(tries.map(({ tier }) => tier)).toEqual([0, 0, 1]);
});

const breakingWith = async (error: Error) => {
	const { build } = aBuild({ checks: [], models: ["home", "strong"] });
	const tries: TryRecord[] = [];
	let checks = 0;
	const outcome = await buildSlice({
		...build,
		onTry: (record) => tries.push(record),
		check: async () => {
			checks += 1;
			if (checks === 1) return FAILED("start");
			if (checks === 2) throw error;
			return PASSED;
		},
	});
	return { tries, outcome };
};

it("stops, and keeps the try, when a check breaks", async () => {
	const { tries, outcome } = await breakingWith(new Error("no such tool"));
	expect(outcome).toEqual({ status: "STOPPED", reason: "no such tool" });
	expect(tries).toMatchObject([{ next: { kind: "ABORT" } }]);
});

it("moves up when the code never ends", async () => {
	const { outcome } = await breakingWith(new TimedOutError("vitest", "late"));
	expect(outcome).toEqual({ status: "PASSED" });
});

it("says so when files could not be put back", async () => {
	const { build } = aBuild({
		checks: [FAILED("start"), FAILED("a")],
		tries: 1,
	});
	const restore = () => {
		throw new Error("These could not be put back: src/login.ts");
	};
	const sandbox = Object.assign(Object.create(build.sandbox), { restore });
	expect(await buildSlice({ ...build, sandbox })).toMatchObject({
		reason: expect.stringMatching(/tries.*could not be put back/),
	});
});

it.each([
	["passes when the rest is right", [PASSED], undefined],
	["says what was refused when it fails", [FAILED("a"), PASSED], /not write x/],
])("judges the files it could take, and %s", async (_, answers, words) => {
	const { build, worked } = aBuild({
		checks: [FAILED("start"), ...answers],
		handIns: [{ ok: true, refused: "You may not write x" }],
	});
	const outcome = await buildSlice(build);
	expect({ outcome, told: worked[1]?.work }).toEqual({
		outcome: { status: "PASSED" },
		told: words && expect.stringMatching(words),
	});
});
