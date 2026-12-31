import type { LanguagePack } from "../core/index.ts";
import type { GateSetup } from "../gates/index.ts";
import { TYPESCRIPT_ONE_WAY_DOORS } from "./typescript/doors.ts";
import { lintGate } from "./typescript/lint-gate.ts";
import { missingTools } from "./typescript/missing-tools.ts";
import { mutationGate } from "./typescript/mutation-gate.ts";
import { runTests } from "./typescript/run-tests.ts";
import { testGate } from "./typescript/test-gate.ts";
import { typescriptTestText } from "./typescript/test-text.ts";
import { typeGate } from "./typescript/type-gate.ts";
import { typescriptCurator } from "./typescript/typescript-curator.ts";

export const typescriptPack = (setup: GateSetup): LanguagePack => ({
	id: "typescript",
	gates: {
		build: typeGate(setup),
		lint: lintGate(setup),
		test: testGate(setup),
		mutation: mutationGate(setup),
	},
	curator: typescriptCurator,
	missingTools,
	testText: typescriptTestText,
	runTests: runTests(setup.runTool),
	oneWayDoorGlobs: TYPESCRIPT_ONE_WAY_DOORS,
});
