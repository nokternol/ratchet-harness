import { aRepo, putFile } from "./a-repo.ts";

const CONFIG = {
	compilerOptions: {
		target: "ES2022",
		module: "NodeNext",
		moduleResolution: "NodeNext",
		strict: true,
		noEmit: true,
		allowImportingTsExtensions: true,
		paths: { "#lib/*": ["./src/lib/*"] },
		types: [],
	},
	include: ["src", "tests"],
};

/** A TypeScript project that holds these files. `#lib/*` stands for src/lib. */
export const aTsProject = (files: Readonly<Record<string, string>>): string => {
	const root = aRepo();
	putFile(root, "package.json", '{ "type": "module" }');
	putFile(root, "tsconfig.json", JSON.stringify(CONFIG));
	for (const [path, text] of Object.entries(files)) putFile(root, path, text);
	return root;
};

/** The line that imports these names from there. */
export const importing = (names: string, from: string): string =>
	`import { ${names} } from "${from}";\n`;
