import { expect, it, onTestFinished } from "vitest";
import { servePage } from "../../src/hitl/serve-page.ts";

it("lets the page reach nothing but its own server", async () => {
	const server = await servePage({ page: "<p>Decide</p>", onWindow: () => {} });
	onTestFinished(() => server.close());
	const { headers } = await fetch(server.url);
	expect(headers.get("content-security-policy")).toBe(
		"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
	);
});
