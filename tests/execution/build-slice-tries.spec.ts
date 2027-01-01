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

const triesOfHandIns = async (
	handIns: NonNullable<Parameters<typeof aBuild>[0]["handIns"]>,
	telling: Partial<Parameters<typeof aBuild>[0]> = {},
) => {
	const { build } = aBuild({
		checks: [FAILED("start"), PASSED],
		handIns,
		...telling,
	});
	const tries: TryRecord[] = [];
	await buildSlice({ ...build, onTry: (record) => tries.push(record) });
	return { tries };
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

it("keeps a reply that could not be used apart from work that failed", async () => {
	const { tries } = await triesOfHandIns([
		{ ok: false, problem: "Reply is not valid JSON" },
		{ ok: true },
	]);
	expect(tries.map(({ result }) => result)).toEqual([
		{ unusable: "Reply is not valid JSON" },
		PASSED,
	]);
});

it("moves up after as many useless replies as a model may have tries, and pays for no diagnosis", async () => {
	const { tries } = await triesOfHandIns(
		[
			{ ok: false, problem: "Reply is not valid JSON" },
			{ ok: false, problem: "Reply is not valid JSON" },
			{ ok: false, problem: "Reply is not valid JSON" },
			{ ok: true },
		],
		{ models: ["small", "large"], tries: 3, triage: [] },
	);
	expect(tries.map(({ tier }) => tier)).toEqual([0, 0, 0, 1]);
});

it("still says what fails after a reply that could not be used", async () => {
	const { build, worked } = aBuild({
		checks: [FAILED("start"), FAILED("the door is open"), PASSED],
		handIns: [
			{ ok: true },
			{ ok: false, problem: "Reply is not valid JSON" },
			{ ok: false, problem: "You may not write x" },
			{ ok: true },
		],
	});
	await buildSlice(build);
	expect(worked[3]?.work).toMatch(/the door is open[\s\S]*You may not write x/);
});

it("first says which tests must pass, and nothing of how the project failed without the work", async () => {
	const { build, worked } = aBuild({ checks: [FAILED("start"), PASSED] });
	await buildSlice(build);
	expect(worked[0]?.work).toContain("# These tests must pass\ntests/login");
	expect(worked[0]?.work).not.toContain("Failures from");
});
