import { posix } from "node:path";
export const isInsideRepo = (path: string): boolean =>
	posix.normalize(path) === path &&
	path !== "." &&
	!path.startsWith("/") &&
	path.split("/")[0] !== ".." &&
	!path.includes("\\");
