import { mkdirSync, readdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { aRepo, putFile } from "./a-repo.ts";

const OURS = join(import.meta.dirname, "../../node_modules");

/** A small real project that passes every check: `src/add.ts`, its test, and this repo's own tools. */
export const aProject = (
	files: Readonly<Record<string, string>> = {},
): string => {
	const root = aRepo();
	mkdirSync(join(root, "node_modules"));
	for (const name of readdirSync(OURS))
		if (![".cache", ".vite", ".vitest-cache"].includes(name))
			symlinkSync(join(OURS, name), join(root, "node_modules", name));
	const all = {
		"package.json": '{ "type": "module" }\n',
		"biome.json": '{ "files": { "includes": ["src/**", "tests/**"] } }\n',
		"tsconfig.json":
			'{ "compilerOptions": { "strict": true, "module": "NodeNext", "target": "ES2022", "skipLibCheck": true, "types": [] }, "include": ["src", "tests"] }\n',
		"src/add.ts":
			"export const add = (a: number, b: number): number => a + b;\n",
		"tests/add.spec.ts":
			'import { expect, it } from "vitest";\nimport { add } from "../src/add.js";\n\nit("adds", () => {\n\texpect(add(1, 1)).toBe(2);\n});\n',
		...files,
	};
	for (const [path, text] of Object.entries(all)) putFile(root, path, text);
	return root;
};
