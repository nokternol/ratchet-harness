import { existsSync, readFileSync } from "node:fs";

export const loadPage = (file: string): string => {
	if (!existsSync(file)) {
		throw new Error("The decision page is not built. Run: npm run build");
	}
	return readFileSync(file, "utf-8");
};
