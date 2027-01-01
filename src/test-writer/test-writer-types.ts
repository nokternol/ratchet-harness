import type {
	Advice,
	LanguagePack,
	ListedFile,
	LlmClient,
	TestTextRules,
} from "../core/index.ts";
import type { GateResult } from "../gates/index.ts";

/** What a plan says of its tests. */
export interface TestList {
	/** File, then its text, as the plan gives it. */
	readonly contracts: ReadonlyMap<string, string>;
	readonly language: string;
	/** Test file, then what it holds. */
	readonly files: ReadonlyMap<string, ListedFile>;
}

/** One try of one model at a test file. */
export interface TestTry {
	readonly file: string;
	/** The model's place among those that may write tests, from 0. */
	readonly writer: number;
	/** Counted from 1 for each model. */
	readonly attempt: number;
	/** Why it was refused. None when it was kept. */
	readonly faults: readonly string[];
}

export interface WriteTestsRequest {
	readonly file: string;
	readonly list: TestList;
	readonly model: LlmClient;
	readonly repoRoot: string;
	/** Every file that git knows and does not ignore. */
	readonly repoFiles: () => Promise<readonly string[]>;
	/** Type check and lint of these files. */
	readonly check: (files: readonly string[]) => Promise<GateResult>;
	readonly runTests: (
		file: string,
	) => ReturnType<NonNullable<LanguagePack["runTests"]>>;
	/** How this language's test files are read. */
	readonly testText?: TestTextRules | undefined;
	readonly advice?: readonly Advice[] | undefined;
	/** Told of each try as it ends, refused or not. */
	readonly onTry?: ((record: Omit<TestTry, "writer">) => void) | undefined;
}

export type Written =
	| { readonly ok: true }
	| {
			readonly ok: false;
			readonly problem: string;
			/** Only the plan can mend it, so no other model is asked. */
			readonly isPlans?: boolean;
	  };
