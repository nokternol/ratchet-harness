import { textIn } from "../disk/index.ts";

export const loadPage = (file: string): string => {
	const page = textIn(file);
	if (page === undefined)
		throw new Error("The decision page is not built. Run: npm run build");
	return page;
};
