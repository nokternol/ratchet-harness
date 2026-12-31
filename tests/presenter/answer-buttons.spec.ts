import { expect, it } from "vitest";
import { showDecision } from "../../packages/presenter/src/show-decision.ts";
import { aDecision, aWindowBody } from "../support/a-decision.ts";

const buttons = () => {
	const { body } = aWindowBody();
	showDecision(body, aDecision());
	return [...body.querySelectorAll("button")];
};

it("offers two answers", () => {
	expect(buttons().map((button) => button.textContent)).toEqual([
		"Agree",
		"Reply",
	]);
});

it("names the key that replies, and none that agrees", () => {
	expect(
		buttons().map((button) => button.getAttribute("aria-keyshortcuts")),
	).toEqual([null, "r"]);
});
