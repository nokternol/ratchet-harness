import {
	appendFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	readlinkSync,
	realpathSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** Only its owner may read what is private. */
interface Putting {
	readonly isPrivate?: boolean;
	/** Refuses when there is a file already. */
	readonly isNew?: boolean;
}

const modeOf = ({ isPrivate }: Putting, mode: number) =>
	isPrivate ? { mode } : {};

const makeFolderOf = (path: string, putting: Putting): void => {
	mkdirSync(dirname(path), { recursive: true, ...modeOf(putting, 0o700) });
};

export const isThere = (path: string): boolean => existsSync(path);

export const isFile = (path: string): boolean =>
	statSync(path, { throwIfNoEntry: false })?.isFile() === true;

/** What a file holds. Nothing, when there is no file. */
export const textIn = (path: string): string | undefined =>
	existsSync(path) ? readFileSync(path, "utf8") : undefined;

/** Writes a file, and makes the folders it needs. */
export const putText = (
	path: string,
	text: string,
	putting: Putting = {},
): void => {
	makeFolderOf(path, putting);
	writeFileSync(path, text, {
		flag: putting.isNew ? "wx" : "w",
		...modeOf(putting, 0o600),
	});
};

/** Adds to the end of a file, and makes it if it is not there. */
export const addText = (
	path: string,
	text: string,
	putting: Putting = {},
): void => {
	makeFolderOf(path, putting);
	appendFileSync(path, text, modeOf(putting, 0o600));
};

/** Takes away a file, or a folder and all that is in it. */
export const remove = (path: string): void =>
	rmSync(path, { recursive: true, force: true });

export const move = (from: string, to: string): void => renameSync(from, to);

/** The names in a folder. None, when there is no folder. */
export const namesIn = (folder: string): readonly string[] =>
	existsSync(folder) ? readdirSync(folder) : [];

/** Every file in a folder and in those inside it, by its path from there. */
export const filesUnder = (folder: string): readonly string[] =>
	namesIn(folder).flatMap((name) =>
		lstatSync(join(folder, name)).isDirectory()
			? filesUnder(join(folder, name)).map((path) => join(name, path))
			: [name],
	);

/** Where a link leads, as it was written. Nothing, when it is no link. */
export const linkAt = (path: string): string | undefined =>
	lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()
		? readlinkSync(path)
		: undefined;

/** The path with every link on the way followed. */
export const realPath = (path: string): string => realpathSync(path);

/** Makes an empty folder that nothing else uses. */
export const freshFolder = (name: string, parent = tmpdir()): string => {
	mkdirSync(parent, { recursive: true });
	return realpathSync(mkdtempSync(join(parent, name)));
};
