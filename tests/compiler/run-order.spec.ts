import { expect, it } from "vitest";
import { runOrder } from "../../src/compiler/run-order.ts";
import { aDraft } from "../support/a-draft.ts";

it.each([
	{
		plan: "no needs",
		slices: [aDraft({ id: "b" }), aDraft({ id: "a" }), aDraft({ id: "c" })],
		order: ["b", "a", "c"],
	},
	{
		plan: "users written before what they need",
		slices: [
			aDraft({ id: "c", needs: ["b"] }),
			aDraft({ id: "b", needs: ["a"] }),
			aDraft({ id: "a" }),
		],
		order: ["a", "b", "c"],
	},
	{
		plan: "two slices between a first and a last",
		slices: [
			aDraft({ id: "top", needs: ["left", "right"] }),
			aDraft({ id: "right", needs: ["base"] }),
			aDraft({ id: "left", needs: ["base"] }),
			aDraft({ id: "base" }),
		],
		order: ["base", "right", "left", "top"],
	},
	{
		plan: "a slice freed early, written before one that needs nothing",
		slices: [
			aDraft({ id: "a" }),
			aDraft({ id: "b", needs: ["a"] }),
			aDraft({ id: "c" }),
		],
		order: ["a", "b", "c"],
	},
])(
	"puts needs first, then keeps the written order: $plan",
	({ slices, order }) => {
		expect(runOrder(slices)).toEqual(order);
	},
);
