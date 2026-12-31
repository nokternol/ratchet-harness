import { accessSync, constants, statSync } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";

const canRun = (file: string): boolean => {
	try {
		accessSync(file, constants.X_OK);
		return statSync(file).isFile();
	} catch {
		return false;
	}
};

/** Tells which programs the folders of a search path hold. A folder that is not named in full is passed over. */
export const hasCommand = (path: string): ((command: string) => boolean) => {
	const folders = path.split(delimiter).filter(isAbsolute);
	return (command) => folders.some((folder) => canRun(join(folder, command)));
};
