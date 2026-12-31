import { expect, it } from "vitest";
import { aDecision, aPage } from "../support/a-page.ts";

const short = {
	...{ questions: ["Which tax"], guesses: ["rounds down"] },
	settled: [{ name: "adds up", source: "said" as const }],
	leftOut: ["Showing prices"],
};
const changes = {
	...{ gone: ["holds a refund"], altered: ["adds up"], leftOut: [] },
	added: [{ name: "rounds down", source: "guess" as const }],
	...{ takenUp: [], otherLines: 3, asked: ["Which tax"], notAsked: ["Euros"] },
};
const showing = (given: Parameters<typeof aDecision>[0]) => {
	const page = aPage();
	page.hears(aDecision(given));
	page.waits(1000);
	return page;
};

it("puts what needs the owner first, and folds the rest away", () => {
	expect(showing({ short }).text()).toMatch(
		/What still needs you.*Which tax.*rounds down.*The rest of the plan in 2 lines.*adds up.*Showing prices/s,
	);
});

it("lists every change, a loss first", () => {
	expect(showing({ short: { ...short, changes } }).text()).toMatch(
		/Since you last lookedGoneholds a refund.*Newrounds downGuess.*Alteredadds up.*New questionWhich tax.*Not askedEuros.*3 other lines of the plan changed/s,
	);
});

it("lets nobody agree to changes they have not had in view", () => {
	const page = aPage();
	page.showsQuestionEnd(false);
	page.hears(aDecision({ short: { ...short, changes } }));
	page.waits(1000);
	page.clicks("Agree");
	expect(page.sent).toEqual([]);
	expect(page.text()).toContain("Read to the end of the changes to agree.");
});

it("lets nobody give the last yes without the guesses in view", () => {
	const page = aPage();
	page.showsQuestionEnd(false);
	const last = { ...short, questions: [] };
	page.hears(aDecision({ index: 1, total: 1, short: last }));
	expect(page.text()).toContain("Read to the end of the guesses to agree.");
	expect(page.text()).toContain("What your agent guessed");
});

it("shows their words, and each step, while the agent works", () => {
	const page = showing({});
	page.types("Use days");
	page.clicks("Send reply");
	page.hears({ type: "PROGRESS", text: "Your agent has your reply." });
	expect(page.text()).toMatch(
		/Working on your replyUse days.*Sent to your agent\..*Your agent has your reply\..*tell your agent to carry on/s,
	);
	expect(page.text()).not.toContain("Sessions move to the database");
});

it("puts the next question in place of the steps", () => {
	const page = showing({});
	page.types("Use days");
	page.clicks("Send reply");
	page.hears(aDecision({ id: 8, title: "Which queue" }));
	expect(page.text()).toContain("Which queue");
	expect(page.text()).not.toContain("Working on your reply");
});

it("never puts a step over a question that waits", () => {
	const page = showing({});
	page.hears({ type: "PROGRESS", text: "Checking" });
	expect(page.text()).toContain("Sessions move to the database");
	expect(page.text()).not.toContain("Checking");
});

it("says so when the harness goes while they wait for their agent", () => {
	const page = showing({});
	page.types("Use days");
	page.clicks("Send reply");
	page.loses();
	expect(page.text()).toContain("The harness has stopped");
});
