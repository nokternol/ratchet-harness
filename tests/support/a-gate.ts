import type {
	GateResult,
	GateSetup,
	SavedResults,
	ToolCommand,
	ToolRun,
} from "../../src/gates/gate-types.ts";
import type {
	MutationReport,
	TestReport,
} from "../../src/packs/typescript/reports.ts";
import { putFile } from "./a-repo.ts";

/** A stand-in for running programs. It remembers each command, writes the files it is told to, and gives one result. */
export const aTool = ({
	exitCode = 0,
	stdout = "",
	writes = {},
}: Partial<ToolRun> & {
	/** Text for each path, put in the folder the program runs in. */
	readonly writes?: Readonly<Record<string, string>>;
} = {}) => {
	const commands: ToolCommand[] = [];
	const runTool = async (command: ToolCommand): Promise<ToolRun> => {
		commands.push(command);
		for (const [path, text] of Object.entries(writes))
			putFile(command.cwd, path, text);
		return { exitCode, stdout };
	};
	return { runTool, commands };
};

/** What a gate is told: everything in scope, nothing pending or changed, unless told otherwise. */
export const aSetup = (telling: Partial<GateSetup> = {}): GateSetup => ({
	runTool: aTool().runTool,
	scope: { kind: "all" },
	pendingOracles: [],
	changedLines: [],
	...telling,
});

type TestFile = TestReport["files"][number];

/** One test file's results: a single passing test, unless told otherwise. */
export const aTestFile = (telling: Partial<TestFile> = {}): TestFile => ({
	path: "tests/login.spec.ts",
	errors: [],
	tests: [{ name: "logs in", state: "passed", errors: [] }],
	...telling,
});

type Mutant = MutationReport["files"][string]["mutants"][number];

/** One mutant that a test caught, unless told otherwise. */
export const aMutant = (telling: Partial<Mutant> = {}): Mutant => ({
	mutatorName: "EqualityOperator",
	replacement: "a <= b",
	status: "Killed",
	location: { start: { line: 4 } },
	...telling,
});

/** A type check that found one fault in src/a.ts. */
export const aFailedResult = (): GateResult => ({
	passed: false,
	packet: {
		stage: "build",
		fingerprint: "0123456789abcdef",
		total_count: 1,
		truncated_count: 0,
		items: [
			{
				stage: "build",
				file: "src/a.ts",
				line: 2,
				code: "TS2322",
				message: "Wrong type.",
			},
		],
	},
});

/** Saved results kept in memory, starting with these. */
export const aMemory = (
	saved: Readonly<Record<string, GateResult>> = {},
): SavedResults => {
	const results = new Map(Object.entries(saved));
	return {
		get: async (key) => results.get(key),
		put: async (key, result) => void results.set(key, result),
	};
};

/** A stand-in for running programs that gives a different result each time, in this order. */
export const aToolInTurn = (...turns: Parameters<typeof aTool>[0][]) => {
	const commands: ToolCommand[] = [];
	const runTool = (command: ToolCommand): Promise<ToolRun> => {
		const turn = turns[commands.length];
		commands.push(command);
		return aTool(turn).runTool(command);
	};
	return { runTool, commands };
};
