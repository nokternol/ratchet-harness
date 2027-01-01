import { beforeEach, expect, it, vi } from "vitest";
import { writePlan } from "../../src/compiler/write-plan.ts";
import { freshFolder, move, putText, remove } from "../../src/disk/index.ts";
import { aPlan } from "../support/a-plan.ts";

vi.mock("../../src/disk/index.ts");

beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(freshFolder).mockReturnValue("/project/.plans/.new-1");
});

it("clears what it wrote, and says why, when a slice cannot be written", () => {
	vi.mocked(putText).mockImplementation((path) => {
		if (path.includes("/slices/")) throw new Error("The disk is full");
	});
	expect(() => writePlan("/project", aPlan())).toThrow("The disk is full");
	expect(remove).toHaveBeenCalledExactlyOnceWith("/project/.plans/.new-1");
	expect(move).not.toHaveBeenCalled();
});

it("puts the plan in its place only once all of it is written", () => {
	writePlan("/project", aPlan());
	expect(move).toHaveBeenCalledExactlyOnceWith(
		"/project/.plans/.new-1",
		"/project/.plans/accounts",
	);
	const [moved = 0] = vi.mocked(move).mock.invocationCallOrder;
	const written = vi.mocked(putText).mock.invocationCallOrder;
	expect(Math.max(...written)).toBeLessThan(moved);
});
