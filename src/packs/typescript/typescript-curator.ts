import { relative, resolve } from "node:path";
import type {
	ExportDeclaration,
	ImportDeclaration,
	Statement,
} from "typescript/ast";
import {
	isExportDeclaration,
	isImportDeclaration,
	isStringLiteral,
} from "typescript/ast/is";
import { API, type Program } from "typescript/sync";
import type { ContextCurator } from "../../core/index.ts";

type Link = ImportDeclaration | ExportDeclaration;

/** The files in the repo that this one names in statements of one kind. */
function linkedFrom(
	program: Program,
	root: string,
	entry: string,
	isLink: (statement: Statement) => statement is Link,
): string[] {
	const source = program.getSourceFile(resolve(root, entry));
	return (source?.statements ?? []).flatMap((statement) => {
		if (!source || !isLink(statement)) return [];
		const { moduleSpecifier } = statement;
		if (!moduleSpecifier || !isStringLiteral(moduleSpecifier)) return [];
		const module = program.getResolvedModuleFromModuleSpecifier(
			moduleSpecifier,
			source.fileName,
		);
		if (!module || module.isExternalLibraryImport) return [];
		const path = relative(root, module.resolvedFileName);
		return path.startsWith("../") ? [] : [path];
	});
}

/** The files imported, then those that they pass on, as an index only names the files that hold its types. */
function filesToShow(program: Program, root: string, entries: string[]) {
	const asked = new Set(entries);
	const found = new Set(
		entries
			.flatMap((entry) => linkedFrom(program, root, entry, isImportDeclaration))
			.filter((path) => !asked.has(path)),
	);
	// A set also visits what is added while it is read, so this follows an index that passes on another.
	for (const path of found) {
		for (const passed of linkedFrom(program, root, path, isExportDeclaration))
			if (!asked.has(passed)) found.add(passed);
	}
	return [...found];
}

function declarations(program: Program, file: string) {
	const source = program.getSourceFile(file);
	if (source?.isDeclarationFile) return source.text;
	const { outputFiles } = program.getDeclarationEmit([file]);
	return [...outputFiles.values()].map((output) => output.text).join("\n");
}

/** Whether the file itself declares and exports one of these names. */
function exportsAny(
	program: Program,
	file: string,
	names: readonly string[],
): boolean {
	const text = program.getSourceFile(file)?.text ?? "";
	return names.some((name) =>
		new RegExp(
			`^export (?:declare )?(?:abstract )?(?:async )?(?:type|interface|const|function|class|enum) ${name}\\b`,
			"m",
		).test(text),
	);
}

export const typescriptCurator: ContextCurator = {
	async curate(
		repoRoot,
		entryFiles,
		most = Number.POSITIVE_INFINITY,
		{ isIgnored = () => false, named = [] } = {},
	) {
		const api = new API({ cwd: repoRoot });
		try {
			const config = api.parseConfigFile(resolve(repoRoot, "tsconfig.json"));
			if (config.errors.length) throw new Error("Cannot open tsconfig.json");
			const entries = entryFiles.map((file) => resolve(repoRoot, file));
			const snapshot = api.createSnapshot({
				createPrograms: [
					{
						rootFiles: [...config.fileNames, ...entries],
						compilerOptions: config.options,
					},
				],
			});
			const [program] = snapshot.operation.createdPrograms;
			const paths: string[] = [];
			let formatted = "";
			const linked = filesToShow(program, repoRoot, entryFiles);
			const homes = config.fileNames
				.filter((file) => exportsAny(program, file, named))
				.map((file) => relative(repoRoot, file))
				.filter((path) => !entryFiles.includes(path));
			for (const path of new Set([...linked, ...homes])) {
				if (isIgnored(path)) continue;
				const shown = `// ${path}\n${declarations(program, resolve(repoRoot, path))}`;
				const longer = formatted ? `${formatted}\n${shown}` : shown;
				if (longer.length > most) continue;
				paths.push(path);
				formatted = longer;
			}
			return { paths, formatted };
		} finally {
			api.close();
		}
	},
};
