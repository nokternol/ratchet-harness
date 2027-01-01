import type { LlmClient } from "../../src/core/contracts.ts";
import type {
	HandIn,
	SliceBuild,
} from "../../src/execution/execution-types.ts";
import type { GateResult } from "../../src/gates/gate-types.ts";
import { aModel } from "./a-model.ts";
import { aPacket } from "./a-packet.ts";
import { aSlice } from "./a-plan.ts";
import { aSandbox } from "./a-sandbox.ts";

export const PASSED: GateResult = { passed: true };
export const FAILED = (fingerprint: string, count = 1): GateResult => ({
	passed: false,
	packet: aPacket(fingerprint, { count }),
});

/**
 * A slice to build, where each check gives the next answer and each try writes `code from try N`.
 * `worked` holds what each model was told. Checking more often than there are answers is an error.
 */
export const aBuild = ({
	checks,
	handIns = [],
	models = ["home"],
	triage = [],
	tries = 10,
}: {
	readonly checks: readonly GateResult[];
	readonly handIns?: readonly HandIn[];
	readonly models?: readonly string[];
	readonly triage?: readonly string[];
	/** Tries each model may have. */
	readonly tries?: number;
}) => {
	const slice = aSlice({ id: "login" });
	const worked: { readonly model: string; readonly work: string }[] = [];
	/** Each model answers with its own name. */
	const named: LlmClient[] = models.map((name) => ({
		complete: async () => ({ text: name }),
	}));
	let checked = 0;
	const build: SliceBuild = {
		slice: {
			...slice,
			harness: { ...slice.harness, max_ratchet_iterations: tries },
		},
		repoRoot: "/repo",
		sandbox: aSandbox({
			files: {
				"src/login.ts": "the old code",
				"src/money.ts": "the money code",
				"tests/login.spec.ts": "the login test",
			},
		}),
		oracles: ["tests/login.spec.ts", "tests/other.spec.ts"],
		oneWayDoors: ["**/package.json"],
		buildsOn: [],
		isIgnored: (path) => path === ".env",
		models: named,
		triageModel: aModel(...triage),
		maxTriagePatches: 2,
		execute: async ({ model, work, sandbox }) => {
			const { text: name } = await model.complete({
				system: "",
				user: work,
			});
			worked.push({ model: name, work });
			sandbox.write("src/login.ts", `code from try ${worked.length}`);
			return handIns[worked.length - 1] ?? { ok: true };
		},
		curator: {
			curate: async (_, files, most) => ({
				paths: [],
				formatted: `types for ${files.join(" ")}, at most ${most} characters`,
			}),
		},
		check: async () => {
			const answer = checks[checked];
			checked += 1;
			if (!answer) throw new Error("There are no more checks");
			return answer;
		},
	};
	return { build, worked };
};
