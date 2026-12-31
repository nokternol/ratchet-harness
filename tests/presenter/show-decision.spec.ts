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
	"3 more to agree after this",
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

it("puts the question before all that was said", () => {
	const root = shown({
		text: "Shall I?",
		talk: [{ from: "agent", text: "I changed it", about: "Old", isNew: true }],
	});
	expect(root.textContent).toMatch(
		/Shall I\?.*What was said.*Your agent about “Old” New.*I changed it/s,
	);
});

it("lists each place in the code, even two in one file", () => {
	const root = shown({
		shows: [
			{ path: "src/a.ts", fromLine: 3, toLine: 9 },
			{ path: "src/a.ts", fromLine: 12, toLine: 12 },
			{ path: "README.md" },
		],
	});
	expect(
		[...root.querySelectorAll("button")].map((one) => one.textContent),
	).toEqual(["src/a.ts lines 3 to 9", "src/a.ts line 12", "README.md"]);
});
