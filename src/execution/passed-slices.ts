import type { CompiledSlice } from "../core/index.ts";
import type { GateResult } from "../gates/index.ts";

/** The slices that all passed on one state of the project. */
export interface Passes {
	/** Stands for everything that decided it. */
	readonly key: string;
	/** Their ids. */
	readonly slices: readonly string[];
}

/** Where the last pass of a plan is kept from one run to the next. */
export interface PassStore {
	readonly read: () => Passes | undefined;
	readonly write: (passes: Passes) => void;
	/** The key of the project as it is now, leaving these files out. */
	readonly keyWithout: (paths: readonly string[]) => Promise<string>;
}

const testsOf = (slices: readonly CompiledSlice[]): string[] =>
	slices.flatMap(({ harness }) => harness.readonly_oracle_paths);

/** The checks of the whole project that a slice asks for. Mutation testing looks only at what a slice changed. */
const wholeChecks = ({ harness }: CompiledSlice) =>
	harness.gates.filter((stage) => stage !== "mutation");

/** Remembers which slices pass on the project as it stands. A slice's last check runs every earlier slice's tests too, so one key covers them all. */
export class PassedSlices {
	private passed: readonly CompiledSlice[] = [];
	private readonly all: readonly CompiledSlice[];
	private readonly store: PassStore;

	constructor(all: readonly CompiledSlice[], store: PassStore) {
		this.all = all;
		this.store = store;
	}

	/** The slices that passed in an earlier run, if nothing has changed since. */
	async recall(): Promise<readonly CompiledSlice[]> {
		const saved = this.store.read();
		if (!saved) return [];
		const slices = this.all.filter(({ id }) => saved.slices.includes(id));
		if (saved.key !== (await this.keyFor(slices))) return [];
		this.passed = slices;
		return slices;
	}

	/** Runs a check of the whole project for these slices, and notes a pass. */
	async note(
		slices: readonly CompiledSlice[],
		check: () => Promise<GateResult>,
	): Promise<GateResult> {
		const checked = new Set(slices.flatMap(wholeChecks));
		const still = this.passed.filter(
			(one) =>
				!slices.includes(one) &&
				wholeChecks(one).every((stage) => checked.has(stage)),
		);
		const passed = [...still, ...slices];
		const before = await this.keyFor(passed);
		const result = await check();
		/** What changed while the check ran was not checked. */
		if (result.passed && before === (await this.keyFor(passed))) {
			this.passed = passed;
			this.store.write({ key: before, slices: passed.map(({ id }) => id) });
		}
		return result;
	}

	/** Tests of slices that are not built yet are left out, as they come and go. */
	private keyFor(passed: readonly CompiledSlice[]): Promise<string> {
		const theirs = testsOf(passed);
		const others = this.all.filter((one) => !passed.includes(one));
		return this.store.keyWithout(
			testsOf(others).filter((path) => !theirs.includes(path)),
		);
	}
}
