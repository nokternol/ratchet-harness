import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
	AdviceSchema,
	GateStageSchema,
	type LanguagePack,
	LimitsSchema,
	SETTINGS_FILE,
} from "../core/index.ts";
import {
	type Command,
	CommandSchema,
	commandCheck,
	type GateSetup,
} from "../gates/index.ts";

const GuidanceSchema = z.array(z.string().trim().min(1));

const TestCommandSchema = CommandSchema.extend({
	/** Runs one test file, whose path takes the place of {file}. */
	runOne: z
		.tuple([z.string().min(1)], z.string())
		.refine((words) => words.some((word) => word.includes("{file}")), {
			message: 'It must hold "{file}", which stands for the test file',
		})
		.optional(),
});

/** What a project says of its own checks, in any language. All of it is optional. */
const SettingsSchema = z.strictObject({
	$schema: z.string().optional(),
	checks: z
		.object({
			test: TestCommandSchema.optional(),
		})
		.catchall(z.union([CommandSchema, z.literal(false)]))
		.default({}),
	protects: z.array(z.string().min(1)).default([]),
	advice: z.array(AdviceSchema).default([]),
	/** Added to what an agent or a reviewer is told at each step of a plan. */
	guidance: z
		.strictObject({
			plan: GuidanceSchema,
			decide: GuidanceSchema,
			reply: GuidanceSchema,
			review: GuidanceSchema,
			record: GuidanceSchema,
			tickets: GuidanceSchema,
		})
		.partial()
		.default({}),
	/** Whether starting a plan may ask, once a day, if a newer version is out. */
	updates: z.boolean().default(true),
	...LimitsSchema.shape,
});
export type ProjectSettings = z.infer<typeof SettingsSchema>;
export type GuidanceStep = keyof ProjectSettings["guidance"];

/** Reads ratchet.json, if the project has one. */
export const readSettings = (repoRoot: string): ProjectSettings | undefined => {
	const file = join(repoRoot, SETTINGS_FILE);
	if (!existsSync(file)) return undefined;
	let given: unknown;
	try {
		given = JSON.parse(readFileSync(file, "utf8"));
	} catch (error) {
		throw new Error(`${SETTINGS_FILE} is not JSON: ${String(error)}`);
	}
	const read = SettingsSchema.safeParse(given);
	if (!read.success)
		throw new Error(`${SETTINGS_FILE}: ${z.prettifyError(read.error)}`);
	return read.data;
};

/** For a project with no pack of its own: every check is a command that the project names. */
export const commandPack: LanguagePack = {
	id: "commands",
	gates: {},
	notUsed: ["build", "lint", "mutation", "security"],
	curator: { curate: async () => ({ paths: [], formatted: "" }) },
	oneWayDoorGlobs: [],
};

const isStage = GateStageSchema.safeParse.bind(GateStageSchema);

/** The pack with what the project says laid over it: a built-in check is replaced or switched off, and any other name is added. */
export const withSettings = <P extends Partial<LanguagePack>>(
	pack: P & Pick<LanguagePack, "gates">,
	settings: ProjectSettings,
	setup: GateSetup,
) => {
	const { checks, protects, advice, tries, mutationScore } = settings;
	const commands = Object.entries(checks).flatMap(([name, command]) =>
		command ? [[name, command] as const] : [],
	);
	const builtIn = commands.flatMap(([name, command]) => {
		const stage = isStage(name).data;
		return stage ? [[stage, command] as const] : [];
	});
	const replaced = builtIn.map(([stage]) => stage);
	const off = Object.keys(checks).flatMap((name) =>
		checks[name] === false ? (isStage(name).data ?? []) : [],
	);
	const gateOf = (name: string, { run, failure }: Command) =>
		commandCheck(setup, name, { run, ...(failure && { failure }) });
	const runOne = checks.test?.runOne;
	const { missingTools } = pack;
	return {
		...pack,
		gates: {
			...pack.gates,
			...Object.fromEntries(
				builtIn.map(([stage, command]) => [stage, gateOf(stage, command)]),
			),
		},
		notUsed: [
			...(pack.notUsed ?? []).filter((one) => !replaced.includes(one)),
			...off,
		],
		checks: [
			...(pack.checks ?? []),
			...commands
				.filter(([name]) => !isStage(name).success)
				.map(([name, command]) => gateOf(name, command)),
		],
		protects: [...(pack.protects ?? []), ...protects],
		advice: [...(pack.advice ?? []), ...advice],
		limits: {
			tries: { ...pack.limits?.tries, ...tries },
			mutationScore: { ...pack.limits?.mutationScore, ...mutationScore },
		},
		...(missingTools && {
			missingTools: ((root, stages) =>
				missingTools(
					root,
					stages.filter((one) => !replaced.includes(one)),
				)) satisfies LanguagePack["missingTools"],
		}),
		/** Another test tool also means another way to run and read one file. */
		...(checks.test && { testText: undefined, runTests: undefined }),
		...(runOne && {
			runTests: (async (repoRoot, file) => {
				const [tool, ...args] = runOne.map((word) =>
					word.replaceAll("{file}", file),
				);
				const one = commandCheck(setup, "test", { run: [tool ?? "", ...args] });
				const { passed } = await one.run(repoRoot, []);
				return { passed };
			}) satisfies LanguagePack["runTests"],
		}),
	};
};
