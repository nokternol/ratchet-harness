import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { FailureItem } from "../../core/index.ts";
import { type RunTool, readReport } from "../../gates/index.ts";

const RULES_FILES = [
	".dependency-cruiser.json",
	".dependency-cruiser.js",
	".dependency-cruiser.cjs",
	".dependency-cruiser.mjs",
] as const;

const CycleStep = z.union([z.string(), z.object({ name: z.string() })]);

const Report = z.object({
	summary: z.object({
		violations: z.array(
			z.object({
				from: z.string(),
				to: z.string(),
				cycle: z.array(CycleStep).optional(),
				rule: z.object({
					severity: z.string(),
					name: z.string(),
				}),
			}),
		),
		ruleSetUsed: z
			.object({
				forbidden: z
					.array(
						z.object({
							name: z.string(),
							comment: z.string().optional(),
						}),
					)
					.optional(),
			})
			.optional(),
	}),
});

type Violation = z.infer<typeof Report>["summary"]["violations"][number];

const cycleEdges = (violation: Violation): [string, string][] => {
	if (!violation.cycle || violation.cycle.length === 0) {
		return [[violation.from, violation.to]];
	}
	const steps = violation.cycle.map((step) =>
		typeof step === "string" ? step : step.name,
	);
	const nodes =
		steps[0] === violation.from && steps.length > 1
			? [...steps]
			: [violation.from, ...steps];
	const first = nodes[0];
	if (first !== undefined && nodes[nodes.length - 1] !== first) {
		nodes.push(first);
	}
	const edges: [string, string][] = [];
	for (let i = 0; i < nodes.length - 1; i++) {
		const from = nodes[i];
		const to = nodes[i + 1];
		if (from !== undefined && to !== undefined) {
			edges.push([from, to]);
		}
	}
	return edges;
};

/** The file that holds the project's own import rules, if it has one. */
export const findImportRules = (repoRoot: string): string | undefined =>
	RULES_FILES.find((file) => existsSync(join(repoRoot, file)));

/** Runs dependency-cruiser on a project with import rules and returns each broken error rule as a lint failure. */
export const importFaults = async (
	runTool: RunTool,
	repoRoot: string,
): Promise<FailureItem[]> => {
	const rulesFile = findImportRules(repoRoot);
	if (rulesFile === undefined || !existsSync(join(repoRoot, "src"))) return [];

	const { stdout } = await runTool({
		tool: join(repoRoot, "node_modules/.bin/depcruise"),
		args: ["--config", rulesFile, "--output-type", "json", "src"],
		cwd: repoRoot,
	});
	const report = readReport("depcruise", stdout, Report);

	const comments = new Map<string, string>();
	for (const rule of report.summary.ruleSetUsed?.forbidden ?? []) {
		if (rule.comment) comments.set(rule.name, rule.comment);
	}

	return report.summary.violations
		.filter((v) => v.rule.severity === "error")
		.flatMap((v) => {
			const comment = comments.get(v.rule.name);
			return cycleEdges(v).map(([from, to]) => ({
				stage: "lint" as const,
				file: from,
				code: v.rule.name,
				message: comment
					? `It may not import ${to}. ${comment}`
					: `It may not import ${to}.`,
			}));
		});
};
