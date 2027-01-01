import type { CompiledSlice, LlmClient } from "../core/index.ts";
import type {
	TestList,
	TestTry,
	WriteTestsRequest,
	Written,
} from "./test-writer-types.ts";
import { writeTests } from "./write-tests.ts";

/** Asks each model in turn, until one writes the file or only the plan can mend it. */
export const writtenByOneOf = async (
	models: readonly LlmClient[],
	{
		onTry,
		...request
	}: Omit<WriteTestsRequest, "model" | "onTry"> & {
		readonly onTry?: ((record: TestTry) => void) | undefined;
	},
): Promise<Written> => {
	let written: Written = {
		ok: false,
		problem: `No model in the list may write ${request.file}`,
	};
	for (const [writer, model] of models.entries()) {
		written = await writeTests({
			...request,
			model,
			onTry: (record) => onTry?.({ ...record, writer }),
		});
		if (written.ok || written.isPlans) break;
	}
	return written;
};

/** Writes each listed test file of a slice. When a model cannot, the next one tries. */
export const testWriter =
	({
		list,
		models,
		onTry,
		...tools
	}: Pick<
		WriteTestsRequest,
		"repoRoot" | "repoFiles" | "check" | "runTests" | "testText" | "advice"
	> & {
		readonly list: TestList;
		/** Cheapest first. */
		readonly models: readonly LlmClient[];
		readonly onTry?: (slice: CompiledSlice, record: TestTry) => void;
	}) =>
	async (slice: CompiledSlice): Promise<Written> => {
		for (const file of slice.harness.readonly_oracle_paths) {
			if (!list.files.has(file)) continue;
			const written = await writtenByOneOf(models, {
				...tools,
				file,
				list,
				onTry: (record) => onTry?.(slice, record),
			});
			if (!written.ok) return written;
		}
		return { ok: true };
	};
