import { expect, it } from "vitest";
import { findCycle } from "../../src/compiler/find-cycle.ts";
import { aDraft } from "../support/a-draft.ts";

it.each([
	{
		plan: "a ring behind a slice outside it",
		slices: [
			aDraft({ id: "start", needs: ["a"] }),
			aDraft({ id: "a", needs: ["b"] }),
			aDraft({ id: "b", needs: ["c"] }),
			aDraft({ id: "c", needs: ["a"] }),
		],
		ring: ["a", "b", "c", "a"],
	},
	{
		plan: "a slice that needs itself",
		slices: [aDraft({ id: "a", needs: ["a"] })],
		ring: ["a", "a"],
	},
	{
		plan: "two slices that share a need, with no ring",
		slices: [
			aDraft({ id: "top", needs: ["left", "right"] }),
			aDraft({ id: "left", needs: ["base"] }),
			aDraft({ id: "right", needs: ["base"] }),
			aDraft({ id: "base" }),
		],
		ring: undefined,
	},
])("names exactly the slices in the ring: $plan", ({ slices, ring }) => {
	expect(findCycle(slices)).toEqual(ring);
});
