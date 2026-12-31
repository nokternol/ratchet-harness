import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { readPlan, type SliceDraft } from "../../src/compiler/index.ts";
import { aDraft } from "../support/a-draft.ts";
import { stageAll } from "../support/a-git-repo.ts";
import { aChoice, aPlanningDesk } from "../support/a-planning-desk.ts";
import { putFile } from "../support/a-repo.ts";

const part = (name: string, judges = `src/${name}.ts`) =>
	[
		`### tests/${name}.spec.ts`,
		`Judges: ${judges}`,
		`#### ${name} works`,
		"- Given: `# not a heading`",
		`- Then: \`expect(${name}(1)).toBe(1)\``,
	].join("\n");

const PLAN = [
	"# Ask",
	"Keep a history of totals",
	"# Plan",
	"## Approach",
	"Store first, then show",
	"## Contract",
	"### src/store.ts",
	"````ts",
	"/** ```a fence``` */",
	"export declare const store: (minutes: number) => number;",
	"````",
	"### src/show.ts",
	"```ts",
	"export declare const show: (minutes: number) => number;",
	"```",
	"## Test language",
	"Vitest",
	"## Tests",
	part("store"),
	part("show"),
	"# Decisions",
	aChoice("Limit", "Keep 100. Old ones go."),
].join("\n");

const cutOf = (...slices: SliceDraft[]) =>
	JSON.stringify({ plan_id: "history", slices });

const PARTS = [
	aDraft({ id: "show", needs: ["store"] }),
	aDraft({
		id: "store",
		signals: { harm_past_checks: "Saved times are lost" },
	}),
];

type Telling = Parameters<typeof aPlanningDesk>[0];

/** A plan of two parts that its owner approved, with its tickets written. */
const ticketed = async (telling: Telling = {}) => {
	const desk = await aPlanningDesk({
		planFile: PLAN,
		fileName: "history.md",
		cuts: [cutOf(...PARTS)],
		...telling,
	});
	await desk.runs("next", "history");
	await desk.runs("next", "history");
	const made = await desk.runs("tickets", "history");
	const folder = join(desk.repoRoot, ".plans/history/tickets");
	return {
		...desk,
		made,
		files: () => readdirSync(folder),
		ticket: (file: string) => readFileSync(join(folder, file), "utf8"),
	};
};

/** Another copy of the project, whose owner gets this text from the tracker. */
const elsewhere = async (text: string, telling: Telling = {}) => {
	const desk = await aPlanningDesk({
		cuts: [
			cutOf(
				aDraft({
					id: "afresh",
					writes: ["src/show.ts"],
					oracles: ["tests/show.spec.ts"],
				}),
			),
		],
		...telling,
	});
	putFile(desk.repoRoot, "ticket.txt", text);
	return {
		...desk,
		picked: await desk.runs("pickup", "ticket.txt"),
		next: () => desk.runs("next", "history-show"),
		plan: () =>
			readFileSync(join(desk.repoRoot, "plans/history-show.md"), "utf8"),
		saved: () => readPlan(desk.repoRoot, "history-show"),
	};
};

const SHOW = "02-show.ratchet.json";

it("makes a page and a file for each part, in the order to build them, with no model", async () => {
	const desk = await ticketed();
	expect(desk.made.exitCode).toBe(0);
	expect(desk.files()).toEqual([
		"01-store.md",
		"01-store.ratchet.json",
		SHOW.replace("ratchet.json", "md"),
		SHOW,
	]);
	expect(desk.made.text).toContain("(needs store)");
	expect(desk.made.text).toContain("which tracker they use");
	expect(desk.asked("cut")).toHaveLength(1);
});

it("gives people all they need, and only this part's work", async () => {
	const desk = await ticketed();
	const page = desk.ticket("02-show.md");
	const needed = [
		"A person can use show",
		"Build store (store)",
		"Keep a history of totals",
		"Keep 100. Old ones go.",
		"expect(show(1)).toBe(1)",
		"export declare const store",
	];
	expect(needed.filter((one) => !page.includes(one))).toEqual([]);
	expect(page).not.toContain("expect(store(1))");
	expect(desk.ticket("01-store.md")).not.toContain("declare const show");
});

it("refuses to make tickets from a plan that nobody approved", async () => {
	const desk = await aPlanningDesk();
	expect(await desk.runs("tickets", "time-totals")).toEqual({
		exitCode: 2,
		text: expect.stringContaining("not approved yet"),
	});
});

it("builds an untouched part as it was cut, once it is reviewed and approved again", async () => {
	const from = await ticketed();
	const there = await elsewhere(from.ticket(SHOW));
	expect(there.picked.exitCode).toBe(0);
	expect(there.picked.text).toContain("src/store.ts is not here");
	await there.next();
	expect(there.asked("review")).toHaveLength(1);
	expect(there.saved().ok).toBe(false);
	const { text } = await there.next();
	expect(text).toContain("ratchet run history-show");
	expect(there.asked("cut")).toEqual([]);
	expect(there.saved()).toMatchObject({
		ok: true,
		value: { slices: [{ id: "show", depends_on: [] }] },
	});
	expect(there.saw.join()).toContain("It came from a ticket");
});

it("reads the part out of a page copied from a tracker", async () => {
	const from = await ticketed();
	const comment = '```json\n{ "some": "other code" }\n```';
	const there = await elsewhere(
		`# Build show\n\n${comment}\n\n\`\`\`json\n${from.ticket(SHOW)}\`\`\`\nThanks!`,
	);
	expect(there.picked.exitCode).toBe(0);
	expect(there.plan()).toContain("expect(show(1)).toBe(1)");
});

it.each([
	["nothing", () => "Please build it", "holds no part"],
	[
		"two parts",
		(one: string) => `\`\`\`\n${one}\`\`\`\n\`\`\`\n${one}\`\`\``,
		"more than one part",
	],
	[
		"a damaged part",
		(one: string) => one.replace('"plan": "history"', '"plan": "../../etc"'),
		"damaged",
	],
])("refuses a ticket that holds %s", async (_, from, problem) => {
	const there = await elsewhere(from((await ticketed()).ticket(SHOW)));
	expect(there.picked).toEqual({
		exitCode: 2,
		text: expect.stringContaining(problem),
	});
});

it("cuts afresh when the part was changed for today's code", async () => {
	const from = await ticketed();
	const there = await elsewhere(from.ticket(SHOW));
	putFile(
		there.repoRoot,
		"plans/history-show.md",
		there.plan().replace("Store first", "Store it already"),
	);
	await there.next();
	await there.next();
	expect(there.asked("cut")).toHaveLength(1);
	expect(there.saved()).toMatchObject({
		ok: true,
		value: { slices: [{ id: "afresh" }] },
	});
});

it("shows the owner what a ticket says about harm, which anyone could have changed", async () => {
	const from = await ticketed();
	const there = await elsewhere(from.ticket("01-store.ratchet.json"));
	await there.runs("next", "history-store");
	await there.runs("next", "history-store");
	expect(there.saw.join()).toContain("Saved times are lost");
});

it("never writes over a plan that is there", async () => {
	const from = await ticketed();
	const there = await elsewhere(from.ticket(SHOW));
	putFile(there.repoRoot, "plans/history-show.md", "mine");
	expect(await there.runs("pickup", "ticket.txt")).toMatchObject({
		exitCode: 2,
	});
	expect(there.plan()).toBe("mine");
});

it("names the files that changed since the ticket was made", async () => {
	const desk = await aPlanningDesk({
		planFile: PLAN,
		fileName: "history.md",
		cuts: [cutOf(...PARTS)],
	});
	const commit = () => {
		stageAll(desk.repoRoot);
		const who = ["-c", "user.name=a", "-c", "user.email=a@b.c"];
		execFileSync("git", [...who, "commit", "-qm", "One"], {
			cwd: desk.repoRoot,
		});
	};
	await desk.runs("next", "history");
	await desk.runs("next", "history");
	putFile(desk.repoRoot, "src/store.ts", "one");
	putFile(desk.repoRoot, "src/other.ts", "one");
	commit();
	await desk.runs("tickets", "history");
	putFile(desk.repoRoot, "src/store.ts", "two");
	putFile(desk.repoRoot, "src/other.ts", "two");
	commit();
	const { text } = await desk.runs("pickup", `.plans/history/tickets/${SHOW}`);
	expect(text).toContain("Changed since the ticket was made: src/store.ts\n");
});

it("keeps other parts out, whatever the plan's words hold", async () => {
	const tricky = PLAN.replace(
		"Store first, then show",
		"```run it``` like so\n```sh\n```sh again\n```\nStore first",
	).replace("### Limit", "## Tests");
	const { made, ticket } = await ticketed({ planFile: tricky });
	expect(made.exitCode).toBe(0);
	expect(ticket(SHOW)).not.toContain("expect(store(1))");
	expect(ticket(SHOW)).toContain("Keep 100. Old ones go.");
});

it("keeps a contract that only old tests judge", async () => {
	const desk = await ticketed({
		cuts: [
			cutOf(
				aDraft({
					id: "store",
					writes: ["src/store.ts", "src/show.ts"],
					signals: { estimated_file_count: 2 },
				}),
				aDraft({
					id: "show",
					needs: ["store"],
					writes: ["src/show.ts"],
					oracles: ["tests/show.spec.ts"],
				}),
			),
		],
	});
	expect(desk.made.text).toContain("Wrote 2 tickets");
	expect(desk.ticket("01-store.md")).toMatch(
		/no test of its own shows it[\s\S]*declare const show/,
	);
});
