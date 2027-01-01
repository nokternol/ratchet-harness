import { expect, it } from "vitest";
import {
	type Call,
	eventInWords,
	recorder,
	summaryOf,
} from "../../src/diagnostics/index.ts";
import { aModel } from "../support/a-model.ts";

const recording = () => {
	const told: Call[] = [];
	let time = 0;
	const wait = (ms: number) => {
		time += ms;
	};
	return {
		told,
		wait,
		...recorder(
			(call) => told.push(call),
			() => time,
		),
	};
};

it("tells of a call when it starts and when it ends, with all of it", async () => {
	const { told, model, wait } = recording();
	const client = model("small", {
		complete: async () => {
			wait(2000);
			return { text: "hello" };
		},
	});
	const sent = { system: "Be kind", user: "Hi" };
	expect(await client.complete(sent)).toEqual({ text: "hello" });
	const start = { id: 1, kind: "model", name: "small", from: 0, sent };
	expect(told).toEqual([start, { ...start, to: 2000, got: { text: "hello" } }]);
});

it("keeps why a call failed, and lets it fail", async () => {
	const { told, tool } = recording();
	const run = tool(async () => {
		throw new Error("It is not installed");
	});
	await expect(
		run({ tool: "/bin/vitest", args: ["run"], cwd: "/" }),
	).rejects.toThrow("It is not installed");
	expect(told.at(-1)).toMatchObject({
		name: "vitest run",
		error: "It is not installed",
	});
});

it("keeps what a model's user has learned to tell it", () => {
	const advice = [{ about: "x", say: "y" }] as never;
	const client = { ...aModel(""), advice };
	expect(recording().model("small", client).advice).toBe(advice);
});

const call = (id: number, from: number, to?: number): Call => ({
	id,
	kind: "command",
	name: "vitest run",
	from,
	sent: {},
	...(to !== undefined && { to, got: { exitCode: id === 1 ? 1 : 0 } }),
});

it("says where the time went, and how long nothing ran", () => {
	expect(
		summaryOf(
			[call(1, 1000, 3000), call(2, 2000, 5000), call(3, 9000)],
			10_000,
		),
	).toEqual([
		"Took 10.0s",
		"  command vitest: 3 calls, 6.0s, 1 ended with an error code, 1 never ended",
		"  no call running: 5.0s",
		"  longest time with no call running: 4.0s, from 0:05, after vitest run",
	]);
});

it.each([
	[
		"ended",
		call(1, 0, 61_000),
		undefined,
		"1:01 command vitest run: 61.0s, exit 1",
	],
	["started", call(1, 5000), undefined, "0:05 command vitest run: started"],
	[
		"runs still",
		call(1, 0),
		30_000,
		"0:30 command vitest run: no answer yet, 30.0s",
	],
])("says in a line that a call has %s", (_, one, at, line) => {
	expect(eventInWords(one, at)).toBe(line);
});
