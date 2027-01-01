import {
	copyFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readlinkSync,
	realpathSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

const PACKAGES = "node_modules";
const COMMANDS = ".bin";

/** Links each installed package, so that none is copied. One that is part of the project leads to the copy's own. */
const linkPackages = (from: string, to: string, root: string, copy: string) => {
	mkdirSync(to, { recursive: true });
	for (const name of readdirSync(from)) {
		/** The rest that start with a dot are tools' caches, which a copy would change for the project. */
		if (name.startsWith(".") && name !== COMMANDS) continue;
		const source = join(from, name);
		if (name.startsWith("@")) {
			linkPackages(source, join(to, name), root, copy);
			continue;
		}
		const inside = relative(root, realpathSync(source));
		const isOwn = !inside.startsWith("..") && !inside.includes(PACKAGES);
		symlinkSync(isOwn ? join(copy, inside) : source, join(to, name));
	}
};

/** A copy of the project in a temporary folder, without the files named. The project itself is never touched. */
export const layOutCopy = (
	repoRoot: string,
	files: readonly string[],
	without: readonly string[],
): string => {
	const root = realpathSync(repoRoot);
	const copy = realpathSync(mkdtempSync(join(tmpdir(), "ratchet-replay-")));
	const left = new Set(without);
	const folders = new Set(["."]);
	for (const file of files) {
		if (left.has(file) || !existsSync(join(root, file))) continue;
		mkdirSync(dirname(join(copy, file)), { recursive: true });
		const [source, target] = [join(root, file), join(copy, file)];
		/** A link that git keeps may lead to a whole folder. */
		if (lstatSync(source).isSymbolicLink())
			symlinkSync(readlinkSync(source), target);
		else copyFileSync(source, target);
		if (file.endsWith("/package.json")) folders.add(dirname(file));
	}
	for (const folder of folders) {
		const packages = join(root, folder, PACKAGES);
		if (existsSync(packages))
			linkPackages(packages, join(copy, folder, PACKAGES), root, copy);
	}
	return copy;
};
