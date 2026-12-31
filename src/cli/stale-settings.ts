import { existsSync } from "node:fs";
import { join } from "node:path";
import {
	GateStageSchema,
	hasCommand,
	type LanguagePack,
	matchesPath,
	SETTINGS_FILE,
} from "../core/index.ts";
import { readSettings } from "./project-settings.ts";

/** Settings that can be read, but no longer point at anything. They do no harm by themselves, so nothing else would say. */
export const staleSettings = ({
	repoRoot,
	pack,
	files,
	path,
}: {
	readonly repoRoot: string;
	readonly pack: Partial<LanguagePack>;
	/** Every file that git does not ignore. */
	readonly files: readonly string[];
	/** Where programs are looked for. */
	readonly path: string;
}): string[] => {
	const settings = readSettings(repoRoot);
	if (!settings) return [];
	const { checks, advice, protects } = settings;
	const own = (pack.checks ?? []).map(({ stage }) => stage as string);
	const known = [...GateStageSchema.options, ...own].filter(
		(name) => !(pack.notUsed as readonly string[] | undefined)?.includes(name),
	);
	const isThere = (program: string): boolean =>
		program.includes("/")
			? existsSync(join(repoRoot, program)) || existsSync(program)
			: hasCommand(path)(program);
	const fault = (text: string) =>
		`${SETTINGS_FILE}: ${text}. Mend it with the owner, or take it out`;
	return [
		...Object.entries(checks).flatMap(([name, check]) =>
			check && !isThere(check.run[0])
				? [fault(`the check "${name}" runs ${check.run[0]}, which is not here`)]
				: [],
		),
		...advice.flatMap(({ check, say }) =>
			check !== undefined && !known.includes(check)
				? [
						fault(
							`the advice "${say}" is for the check "${check}", which this project does not run`,
						),
					]
				: [],
		),
		...protects
			.filter((glob) => !files.some((file) => matchesPath(file, glob)))
			.map((glob) => fault(`it protects ${glob}, and no file matches that`)),
	];
};
