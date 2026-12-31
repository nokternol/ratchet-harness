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
}

export type Written =
	| { readonly ok: true }
	| {
			readonly ok: false;
			readonly problem: string;
			/** Only the plan can mend it, so no other model is asked. */
			readonly isPlans?: boolean;
	  };
