import { expect, it } from "vitest";
import {
	PassedSlices,
	type Passes,
} from "../../src/execution/passed-slices.ts";
import type { GateResult } from "../../src/gates/gate-types.ts";
import { aPacket } from "../support/a-packet.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";

const pass = async (): Promise<GateResult> => ({ passed: true });
const first = aSlice({ id: "store" });
const second = aSlice({ id: "login" });
const plain = aSlice({ id: "lintless" });
const third = {
	...plain,
	harness: { ...plain.harness, gates: ["test" as const] },
};
const { slices } = aPlan({ slices: [first, second, third] });

const setUp = () => {
	let saved: Passes | undefined;
	let code = "one";
	const memory = () =>
		new PassedSlices(slices, {
			read: () => saved,
			write: (passes) => {
				saved = passes;
			},
			keyWithout: async (paths) => `${code} without ${paths.join(" ")}`,
		});
	return {
		memory,
		changes: (text: string) => {
			code = text;
		},
		recalled: async () => (await memory().recall()).map(({ id }) => id),
	};
};

it("carries earlier slices forward as each new one changes the project", async () => {
	const { memory, changes, recalled } = setUp();
	const now = memory();
	await now.note([first], pass);
	changes("two");
	await now.note([second], pass);
	expect(await recalled()).toEqual(["store", "login"]);
});

it("does not carry forward a slice that needs a check which was not run", async () => {
	const { memory, recalled } = setUp();
	const now = memory();
	await now.note([first], pass);
	await now.note([third], pass);
	expect(await recalled()).toEqual(["lintless"]);
});

it("keeps the last pass when a later check fails", async () => {
	const { memory, recalled } = setUp();
	const now = memory();
	await now.note([first], pass);
	await now.note([second], async () => ({
		passed: false,
		packet: aPacket("broken"),
	}));
	expect(await recalled()).toEqual(["store"]);
});

it("notes nothing when the project changed while it was checked", async () => {
	const { memory, changes, recalled } = setUp();
	await memory().note([first], async () => {
		changes("two");
		return pass();
	});
	expect(await recalled()).toEqual([]);
});

it("recalls nothing once the project has changed", async () => {
	const { memory, changes, recalled } = setUp();
	await memory().note([first], pass);
	changes("two");
	expect(await recalled()).toEqual([]);
});
