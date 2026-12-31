import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { ratchet } from "../../src/cli/ratchet.ts";
import { aPlanningDesk } from "../support/a-planning-desk.ts";
import { putFile } from "../support/a-repo.ts";

const withSettings = async (settings: object) => {
	const desk = await aPlanningDesk();
	putFile(desk.repoRoot, "ratchet.json", JSON.stringify(settings));
	return desk;
};
/** A project whose checks pass, so that a plan can start. */
const settings = { checks: { test: { run: ["true"] } } };

it("adds the project's own words after the built-in ones, for the reviewer and the agent", async () => {
	const desk = await withSettings({
		guidance: { review: ["Look at tax law"], decide: ["Name the shop"] },
	});
	const { text } = await desk.reviewed();
	expect(text).toMatch(/line manager.*This project adds:\n- Name the shop/s);
	expect(text).not.toContain("Look at tax law");
});

it("refuses guidance for a step that does not exist", async () => {
	const desk = await withSettings({ guidance: { replies: ["Be kind"] } });
	expect((await desk.reviewed()).text).toContain("replies");
});

const starting = async (given: object, latest: string) => {
	const desk = await withSettings({ ...settings, ...given });
	const asked = vi.spyOn(globalThis, "fetch").mockImplementation(
		async () =>
			new Response(null, {
				status: 302,
				headers: { location: `https://x/releases/tag/v${latest}` },
			}),
	);
	const start = (name: string) =>
		ratchet(["start", name, "Add up"], {
			...desk.place,
			releases: "https://x",
		});
	return { start, asked, cache: join(desk.place.cacheFolder, "newest.json") };
};

it("tells of a newer version when a plan starts, and asks once a day", async () => {
	const { start, asked } = await starting({}, "99.0.0");
	expect((await start("one")).text).toContain("ratchet 99.0.0 is out");
	expect((await start("two")).text).toContain("ratchet 99.0.0 is out");
	expect(asked).toHaveBeenCalledTimes(1);
	asked.mockRestore();
});

it("never asks when the project turns it off", async () => {
	const { start, asked } = await starting({ updates: false }, "99.0.0");
	expect((await start("one")).text).not.toContain("is out");
	expect(asked).not.toHaveBeenCalled();
	asked.mockRestore();
});

it("starts the plan although nobody can be asked", async () => {
	const { start, asked } = await starting({}, "99.0.0");
	asked.mockRejectedValue(new Error("offline"));
	expect((await start("one")).exitCode).toBe(0);
	asked.mockRestore();
});
