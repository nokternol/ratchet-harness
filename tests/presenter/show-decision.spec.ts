import { expect, it } from "vitest";
import { showDecision } from "../../packages/presenter/src/show-decision.ts";
import { aDecision, aWindowBody } from "../support/a-decision.ts";

const markup = "<img src=x onerror=alert(1)>";

const shown = (given: Parameters<typeof aDecision>[0] = {}) => {
	const { body } = aWindowBody();
	showDecision(body, aDecision(given));
	return body;
};

it.each([
	"Where sessions live",
	"Sessions move to the database.",
	"Everyone is signed out once.",
	"2 of 5",
])("shows %s", (words) => {
	expect(shown().textContent).toContain(words);
});

it("shows markup as plain text", () => {
	expect(shown({ title: markup }).textContent).toContain(markup);
});

it("makes no element from the text", () => {
	const root = shown({
		title: markup,
		text: markup,
	});
	expect(root.querySelector("img")).toBeNull();
});

it("shows only the latest decision", () => {
	const root = shown();
	showDecision(root, aDecision({ title: "Which queue" }));
	expect(root.textContent).not.toContain("Where sessions live");
});
