import { expect, it } from "vitest";
import { isRunOrder } from "../../src/compiler/is-run-order.ts";
import { aDraft } from "../support/a-draft.ts";

const slices = [
	aDraft({ id: "login" }),
	aDraft({ id: "logout", needs: ["login"] }),
	aDraft({ id: "help" }),
];

it.each([
	{ order: ["login", "logout", "help"], isRight: true },
	{ order: ["help", "login", "logout"], isRight: true },
	{ order: ["login", "logout"], isRight: false },
	{ order: ["login", "logout", "help", "help"], isRight: false },
	{ order: ["login", "logout", "login"], isRight: false },
	{ order: ["login", "logout", "ghost"], isRight: false },
	{ order: ["logout", "login", "help"], isRight: false },
])(
	"says whether $order runs every slice once, after its needs",
	({ order, isRight }) => {
		expect(isRunOrder(order, slices)).toBe(isRight);
	},
);
