import { expect, it } from "vitest";
import { faultsBefore } from "../../src/execution/faults-before.ts";
import { buildFailurePacket } from "../../src/gates/failure-packet.ts";
import type { GateSetup } from "../../src/gates/gate-types.ts";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aFailure } from "../support/a-failure.ts";
import { aLockName } from "../support/a-lock.ts";
import { aSlice } from "../support/a-plan.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

/** What a check says when it cannot tell which file is at fault. */
const NO_FILE = "(project)";
const slice = aSlice({ id: "login" });

/** A project whose lint finds a fault in each of these files. */
const faultsIn = async (files: readonly string[], waiting = [slice]) => {
	const repoRoot = aRepo();
	for (const file of files)
		if (file !== NO_FILE) putFile(repoRoot, file, "text");
	const setups: GateSetup[] = [];
	const items = files.map((file) =>
		aFailure({ stage: "lint", file, line: 3, message: "Not formatted" }),
	);
	const said = await faultsBefore({
		waiting,
		packFor: (setup) => {
			setups.push(setup);
			const passes = { run: async () => ({ passed: true as const }) };
			return {
				gates: {
					build: { stage: "build", ...passes },
					test: { stage: "test", ...passes },
					mutation: {
						stage: "mutation",
						run: async () => {
							throw new Error("It must not run");
						},
					},
					lint: {
						stage: "lint",
						mend: "npx tidy",
						run: async () =>
							files.length === 0
								? { passed: true }
								: { passed: false, packet: buildFailurePacket("lint", items) },
					},
				},
			};
		},
		runTool: toolRunner(1000),
		repoRoot,
		lockName: aLockName(),
	});
	return { said, setups };
};

it("finds nothing wrong with a sound project", async () => {
	expect((await faultsIn([])).said).toBeUndefined();
});

it("names each faulty file, and the command that mends it", async () => {
	const { said } = await faultsIn(["package.json", "src/other.ts"]);
	expect(said).toMatch(
		/lint[\s\S]*package\.json:3: Not formatted[\s\S]*src\/other\.ts[\s\S]*npx tidy/,
	);
});

it("says nothing of files that are still to be built", async () => {
	const own = [
		...slice.harness.allowed_write_globs,
		...slice.harness.readonly_oracle_paths,
	];
	expect((await faultsIn(own)).said).toBeUndefined();
});

it("leaves the tests of work not built yet out of the checks", async () => {
	const { setups } = await faultsIn([]);
	expect(setups[0]?.pendingOracles).toEqual(
		slice.harness.readonly_oracle_paths,
	);
});

it("checks nothing when there is nothing left to build", async () => {
	expect((await faultsIn(["package.json"], [])).setups).toEqual([]);
});

it("goes on when a check cannot say which file is at fault", async () => {
	expect((await faultsIn([NO_FILE])).said).toBeUndefined();
});
