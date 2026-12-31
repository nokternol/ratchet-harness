import {
	type SliceDraft,
	SliceDraftSchema,
} from "../../src/compiler/slice-draft.ts";

export type Telling = {
	readonly id?: string;
	/** The slices it depends on. */
	readonly needs?: readonly string[];
	/** The globs it may write. */
	readonly writes?: readonly string[];
	/** The tests that judge it. */
	readonly oracles?: readonly string[];
	readonly signals?: Partial<SliceDraft["signals"]>;
};

/** The plainest signals: one file, nothing risky. */
export const signals = (
	telling: Partial<SliceDraft["signals"]> = {},
): SliceDraft["signals"] => ({
	estimated_file_count: 1,
	harm_past_checks: null,
	touches_external_io: false,
	...telling,
});

/** A valid draft. Unless told otherwise it needs nothing, writes only `src/<id>.ts`, and is judged by `tests/<id>.spec.ts`. */
export const aDraft = ({
	id = "login",
	needs = [],
	writes = [`src/${id}.ts`],
	oracles = [`tests/${id}.spec.ts`],
	signals: told = {},
}: Telling = {}): SliceDraft =>
	SliceDraftSchema.parse({
		id,
		depends_on: needs,
		signals: signals(told),
		alm: {
			title: `Build ${id}`,
			plain_english_deliverable: `A person can use ${id} from start to finish.`,
			acceptance_criteria: [`Using ${id} gives the agreed result.`],
		},
		harness: {
			allowed_write_globs: writes,
			readonly_oracle_paths: oracles,
		},
	});
