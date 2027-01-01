import { expect, it } from "vitest";
import { requestsIn } from "../../src/planning/look-up.ts";
import { reviewPlan } from "../../src/planning/review-plan.ts";

/** A reviewer that gives these replies in turn, on a project of two files, one of them private. */
const reviewing = async (...replies: string[]) => {
	const sent: string[] = [];
	const files: Record<string, string> = {
		"src/a.ts": "calls total()",
		".env": "SECRET",
	};
	const review = reviewPlan({
		model: {
			complete: async ({ user }) => {
				sent.push(user);
				return { text: replies[sent.length - 1] ?? replies.at(-1) ?? "" };
			},
		},
		ask: "Add times",
		plan: "Change total",
		repoFiles: ["src/a.ts"],
		read: (path) => files[path],
		find: async (words) =>
			words === "total"
				? [{ path: "src/a.ts", line: 7, text: "calls total()" }]
				: [],
	});
	return { findings: await review.catch(String), sent };
};

it("fetches what the reviewer asks to see, then gives its findings", async () => {
	const { findings, sent } = await reviewing(
		"Let me check.\nFIND total\nOPEN src/a.ts",
		"It breaks src/a.ts",
	);
	expect(findings).toBe("It breaks src/a.ts");
	expect(sent[1]).toContain("src/a.ts:7: calls total()");
	expect(sent[1]).toContain("## OPEN src/a.ts\ncalls total()");
});

it("never sends a file that git ignores", async () => {
	const { sent } = await reviewing("OPEN .env", "SOUND");
	expect(sent[1]).toContain("no such file that you may read");
	expect(sent.join()).not.toContain("SECRET");
});

it("says when nothing holds the words", async () => {
	const { sent } = await reviewing("FIND nowhere", "SOUND");
	expect(sent[1]).toContain("No line holds these words");
});

it("does not take endless requests for a review", async () => {
	const { findings, sent } = await reviewing("FIND total");
	expect(findings).toContain("the plan is not reviewed");
	expect(sent).toHaveLength(4);
	expect(sent[3]).toContain("You cannot ask again");
});

it("takes findings that quote a request as findings", () => {
	expect(requestsIn("One\nTwo\nThree\nFour\nI would run:\nFIND total")).toEqual(
		[],
	);
});
