import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { onTestFinished } from "vitest";
import type { ExecutionPlan } from "../../src/core/contracts.ts";

/** An empty repo folder, removed after the test. */
export const aRepo = (): string => {
	const root = mkdtempSync(join(tmpdir(), "ratchet-"));
	onTestFinished(() => rmSync(root, { recursive: true, force: true }));
	return root;
};

/** Writes text to a path inside the repo, making its folders. */
export const putFile = (root: string, path: string, text: string): void => {
	mkdirSync(dirname(join(root, path)), { recursive: true });
	writeFileSync(join(root, path), text);
};

/** Reads a JSON file inside the repo. */
export const jsonIn = (root: string, path: string): unknown =>
	JSON.parse(readFileSync(join(root, path), "utf8"));

/** The names inside the repo's .plans folder, hidden ones too. */
export const plansIn = (root: string): string[] =>
	existsSync(join(root, ".plans")) ? readdirSync(join(root, ".plans")) : [];

/** Puts a plan's files on disk just as given, right or wrong. */
export const putPlan = (
	root: string,
	{ slices, ...manifest }: ExecutionPlan,
): void => {
	const folder = `.plans/${manifest.plan_id}`;
	putFile(root, `${folder}/manifest.json`, JSON.stringify(manifest));
	for (const slice of slices)
		putFile(root, `${folder}/slices/${slice.id}.json`, JSON.stringify(slice));
};
