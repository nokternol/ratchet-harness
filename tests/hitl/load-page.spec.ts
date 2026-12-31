import { join } from "node:path";
import { expect, it } from "vitest";
import { loadPage } from "../../src/hitl/load-page.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

it("gives the page", () => {
	const root = aRepo();
	putFile(root, "index.html", "<p>Decide</p>");
	expect(loadPage(join(root, "index.html"))).toBe("<p>Decide</p>");
});

it("says how to build a page that is missing", () => {
	expect(() => loadPage(join(aRepo(), "index.html"))).toThrow("npm run build");
});
