import { matchesGlob } from "node:path";

/** Node's patterns skip names that start with a dot. Swapping the dot for a character no file uses makes them count. */
const showHidden = (text: string): string =>
	text.replace(/(^|[/{,])\./g, "$1\uE000");

/** A name with brackets in it is also a pattern, which does not match itself, so the same name always counts. */
export const matchesPath = (path: string, glob: string): boolean =>
	path === glob || matchesGlob(showHidden(path), showHidden(glob));
