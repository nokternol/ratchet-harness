import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { readPlan, readWords } from "../../src/compiler/index.ts";
import { aDraft } from "../support/a-draft.ts";
import { aPacket } from "../support/a-packet.ts";
import {
	aChoice,
	aPlanFile,
	aPlanningDesk,
} from "../support/a-planning-desk.ts";
import { putFile } from "../support/a-repo.ts";

type Telling = Parameters<typeof aPlanningDesk>[0];

const planOf = (...choices: string[]) =>
	aPlanFile({ decisions: choices.join("\n") || "None" });

/** A desk whose plan has had its first review. */
const reviewed = async (telling: Telling = {}) => {
	const desk = await aPlanningDesk({ planFile: planOf(), ...telling });
	await desk.reviewed();
	return {
		...desk,
		next: (...answer: string[]) => desk.runs("next", "time-totals", ...answer),
		edits: (text: string) => putFile(desk.repoRoot, desk.file, text),
		isSaved: () => readPlan(desk.repoRoot, "time-totals").ok,
	};
};

it("says what is wrong with a plan before any model is asked", async () => {
	const desk = await aPlanningDesk({ planFile: "# Ask\nAdd up" });
	const { exitCode, text } = await desk.reviewed();
	expect([exitCode, desk.asked("review")]).toEqual([2, []]);
	expect(text).toContain("There is no plan");
});

it("refuses a plan that lists no tests", async () => {
	const desk = await aPlanningDesk({ planFile: "# Ask\nA\n# Plan\nB" });
	expect((await desk.reviewed()).text).toContain("lists no tests");
});

it("refuses a contract that no test judges, which no cut could mend", async () => {
	const desk = await aPlanningDesk({
		planFile: aPlanFile({ contract: "src/lost.ts" }),
	});
	expect(await desk.reviewed()).toEqual({
		exitCode: 2,
		text: expect.stringContaining("src/lost.ts is not judged"),
	});
});

it("refuses to list tests in a file that is there already", async () => {
	const desk = await aPlanningDesk();
	putFile(desk.repoRoot, "tests/history.spec.ts", "// somebody's tests");
	expect(await desk.reviewed()).toEqual({
		exitCode: 2,
		text: expect.stringContaining("tests/history.spec.ts is there already"),
	});
});

it("sends the reviewer the ask, the plan and the code it names", async () => {
	const desk = await aPlanningDesk({
		planFile: aPlanFile({ approach: "Change src/old.ts" }),
	});
	putFile(desk.repoRoot, "src/old.ts", "const old = 1;");
	await desk.reviewed();
	const [sent = ""] = desk.asked("review");
	const needed = ["Keep a history", "Change src/old.ts", "const old = 1;"];
	expect(needed.filter((part) => !sent.includes(part))).toEqual([]);
});

it("never sends the reviewer a file that git ignores", async () => {
	const desk = await aPlanningDesk({
		planFile: aPlanFile({ approach: "Read .env" }),
	});
	putFile(desk.repoRoot, ".gitignore", ".env\n");
	putFile(desk.repoRoot, ".env", "KEY=hush");
	await desk.reviewed();
	expect(desk.asked("review")[0]).not.toContain("hush");
});

it("hands the findings to the agent, and how to write decisions", async () => {
	const desk = await aPlanningDesk({ review: "The limit is wrong" });
	const { text } = await desk.reviewed();
	expect(text).toMatch(/The limit is wrong.*# Decisions/s);
});

it("reviews a plan once", async () => {
	const { next, asked } = await reviewed({ planFile: aPlanFile() });
	await next();
	expect(asked("review")).toHaveLength(1);
});

/** A model that is listed and never answers. */
const gone = {
	via: "openai",
	name: "gone",
	starts: "T3",
	url: "http://127.0.0.1:1/v1",
	model: "gone",
} as const;

it("has the next model review the plan when one gives no answer", async () => {
	const desk = await aPlanningDesk({ review: "The limit is wrong" });
	const [strong] = JSON.parse(readFileSync(desk.place.modelList, "utf8"));
	writeFileSync(desk.place.modelList, JSON.stringify([strong, gone]));
	const { text } = await desk.reviewed();
	expect(text).toMatch(/strong reviewed the plan.*The limit is wrong/s);
	expect(desk.said.join("\n")).toContain("gone gave no review");
});

it("says that nobody else reviewed the plan when no model may", async () => {
	const desk = await aPlanningDesk();
	writeFileSync(
		desk.place.modelList,
		JSON.stringify([{ ...gone, starts: "T2" }]),
	);
	const { text } = await desk.reviewed();
	expect(text).toContain("nobody else has reviewed this plan");
});

it("leaves an approved plan ready to run, in the words approved", async () => {
	const planFile = planOf(aChoice("A"));
	const { next, repoRoot, isSaved } = await reviewed({ planFile });
	const { exitCode, text } = await next();
	expect([exitCode, isSaved(), readWords(repoRoot, "time-totals")]).toEqual([
		0,
		true,
		planFile,
	]);
	expect(text).toContain("ratchet run time-totals");
});

it("asks each decision, then about the plan as a whole, in one window", async () => {
	const planFile = planOf(aChoice("A"), aChoice("B"));
	const { next, saw, windows } = await reviewed({ planFile });
	await next();
	expect([saw.map((one) => one.split(":")[0]), windows()]).toEqual([
		["A", "B", "Build this plan?"],
		1,
	]);
});

it("stays open from the owner's reply to the next question, and says what goes on", async () => {
	const { next, windows, steps, edits, isSaved } = await reviewed({
		planFile: planOf(aChoice("A")),
		decides: ["Use days"],
	});
	await next();
	edits(aPlanFile({ approach: "Show days", decisions: aChoice("A") }));
	await next("It shows days now");
	expect([windows(), isSaved()]).toEqual([1, true]);
	expect(steps).toEqual([
		"Your agent has your reply.",
		"strong is checking what your agent changed.",
	]);
});

it("closes the window once the whole plan is agreed", async () => {
	const { next, runs } = await reviewed();
	await next();
	expect((await runs("window", "shut")).text).toContain("No window is open");
});

/** The owner has replied to A, and the plan was edited after it. */
const edited = async (telling: Telling & { readonly to: string }) => {
	const { to, ...rest } = telling;
	const desk = await reviewed({
		planFile: aPlanFile({
			headlines: ["adds one time", "holds a refund"],
			decisions: [aChoice("A"), aChoice("B")].join("\n"),
		}),
		decides: ["Use days"],
		...rest,
	});
	await desk.next();
	desk.edits(to);
	return desk;
};

const noChange = {
	...{ gone: [], added: [], altered: [], leftOut: [], takenUp: [] },
	...{ otherLines: 0, asked: [], notAsked: [] },
};

it("shows what a reply did to the plan before it asks anything more", async () => {
	const { next, shorts } = await edited({
		to: aPlanFile({
			headlines: ["adds one time", 'shows days | "Keep a history of totals"'],
			decisions: [aChoice("B"), aChoice("C")].join("\n"),
		}),
	});
	await next("It shows days now");
	expect(shorts.map(({ title }) => title)).toEqual([
		...["A", "Here is what changes", "B", "C", "Build this plan?"],
	]);
	expect(shorts[1]).toMatchObject({
		changes: {
			...noChange,
			gone: ["holds a refund"],
			added: [{ name: "shows days", source: "said" }],
			asked: ["C"],
			notAsked: ["A"],
		},
		questions: ["B", "C"],
	});
	expect(shorts[2]?.changes).toBeUndefined();
});

it("shows the changes with the last question when nothing else is left to ask", async () => {
	const { next, shorts } = await edited({
		to: aPlanFile({ decisions: "None" }),
	});
	await next("Cut");
	expect(shorts).toHaveLength(2);
	expect(shorts[1]).toMatchObject({
		title: "Build this plan?",
		changes: { gone: ["holds a refund"], notAsked: ["A", "B"] },
	});
});

it("gives the agent what its edit did, with what the other model found", async () => {
	const { next, asked } = await edited({
		to: aPlanFile({ decisions: aChoice("B") }),
		change: "Refunds went",
	});
	const { text } = await next("It shows days now");
	expect(text).toMatch(/- Gone: holds a refund.*Refunds went/s);
	expect(asked("change")[0]).toContain("- Gone: holds a refund");
});

it("takes a new answer in place of one that the owner has not seen", async () => {
	const { next, saw } = await edited({
		to: aPlanFile({ decisions: aChoice("B") }),
		change: "Refunds went",
	});
	await next("Refunds are in");
	await next("Refunds are out");
	const all = saw.join();
	expect([
		all.includes("Refunds are in"),
		all.includes("Refunds are out"),
	]).toEqual([false, true]);
});

it("asks again when the lines that a decision shows have changed, and not when they moved", async () => {
	const showing = (line: number, words: string) =>
		aPlanFile({
			approach: `${"More\n".repeat(line - 5)}${words}`,
			decisions: `${aChoice("A")}\n- Show: plans/time-totals.md:${line}`,
		});
	const { next, edits, saw } = await reviewed({
		planFile: showing(5, "Keep it a year"),
		decides: ["approve", "Not yet", "Not yet"],
	});
	await next();
	edits(showing(7, "Keep it a year"));
	await next("Moved");
	edits(showing(7, "Keep it a week"));
	await next("Shorter");
	expect(saw.map((one) => one.split(":")[0])).toEqual([
		...["A", "Build this plan?", "Build this plan?"],
		...["Here is what changes", "A", "Build this plan?"],
	]);
});

it("asks about the whole plan although there is nothing to decide", async () => {
	const { next, shown } = await reviewed();
	await next();
	expect(shown()).toBe(1);
});

it("gives the owner's words to the agent, and approves nothing", async () => {
	const { next, isSaved } = await reviewed({
		planFile: planOf(aChoice("A")),
		decides: ["Looks good, but why?"],
	});
	const { text } = await next();
	expect([text.includes("Looks good, but why?"), isSaved()]).toEqual([
		true,
		false,
	]);
});

it("does not go on until the owner has an answer", async () => {
	const { next, shown } = await reviewed({
		planFile: planOf(aChoice("A")),
		decides: ["Why?"],
	});
	await next();
	const { text } = await next();
	expect([text.includes("Why?"), shown()]).toEqual([true, 1]);
});

it("shows the owner the answer beneath what they asked", async () => {
	const { next, saw } = await reviewed({
		planFile: planOf(aChoice("A")),
		decides: ["Why?"],
	});
	await next();
	await next("Because it is quick");
	expect(saw[1]).toBe(
		"A: Shall I do A?\n\nowner: Why?\n\nagent, new: Because it is quick",
	);
});

it("never asks again what is agreed", async () => {
	const { next, saw } = await reviewed({
		planFile: planOf(aChoice("A"), aChoice("B")),
		decides: ["approve", "Why?"],
	});
	await next();
	await next("Because");
	expect(saw.filter((one) => one.startsWith("A:"))).toHaveLength(1);
});

it("asks again when the words of an agreed decision change", async () => {
	const { next, edits, saw } = await reviewed({
		planFile: planOf(aChoice("A"), aChoice("B")),
		decides: ["approve", "Not that"],
	});
	await next();
	edits(planOf(aChoice("A", "Something else?"), aChoice("B")));
	await next("Changed");
	expect(saw).toContain("A: Something else?");
});

const steered = async (change: string) => {
	const desk = await reviewed({
		planFile: planOf(aChoice("A")),
		decides: ["Use days"],
		change,
	});
	await desk.next();
	desk.edits(aPlanFile({ approach: "Show days", decisions: aChoice("A") }));
	return { ...desk, ending: await desk.next("It shows days now") };
};

it("has what a change broke looked for before the plan is approved", async () => {
	const { ending, isSaved, asked } = await steered("The parser has no days");
	expect([ending.text.includes("The parser has no days"), isSaved()]).toEqual([
		true,
		false,
	]);
	expect(asked("change")[0]).toMatch(/Use days.*Store it.*Show days/s);
});

it("reviews a change once, whatever is mended after it", async () => {
	const { edits, next, asked, isSaved } = await steered("A fault");
	edits(aPlanFile({ approach: "Days, mended", decisions: aChoice("A") }));
	await next();
	expect([asked("change").length, isSaved()]).toEqual([1, true]);
});

it("goes straight on when a change broke nothing", async () => {
	const { isSaved } = await steered("SOUND");
	expect(isSaved()).toBe(true);
});

it("does not approve a plan that changed while it was read", async () => {
	let change = () => {};
	const desk = await reviewed({ onShown: () => change() });
	change = () => desk.edits(aPlanFile({ decisions: "None", approach: "Sly" }));
	const { exitCode } = await desk.next();
	expect([exitCode, desk.isSaved(), desk.asked("cut")]).toEqual([1, false, []]);
});

it("approves nothing when the window is closed", async () => {
	const { next, isSaved } = await reviewed({ decides: ["leave"] });
	expect([(await next()).exitCode, isSaved()]).toEqual([1, false]);
});

it("does not ask again when only the cutting failed", async () => {
	const good = JSON.stringify({
		plan_id: "x",
		slices: [aDraft({ id: "history" })],
	});
	const { next, shown, isSaved } = await reviewed({
		cuts: ["no", "no", "no", good],
	});
	const first = await next();
	await next();
	expect([first.exitCode, shown(), isSaved()]).toEqual([1, 1, true]);
});

it("asks again when the plan is mended after the cutting failed", async () => {
	const { next, shown, edits } = await reviewed({ cuts: ["no"] });
	await next();
	edits(aPlanFile({ approach: "Mended", decisions: "None" }));
	await next();
	expect(shown()).toBe(2);
});

it("refuses a slice that may write what the plan never names", async () => {
	const draft = aDraft({ id: "history" });
	const wide = {
		...draft,
		harness: { ...draft.harness, allowed_write_globs: ["src/extra.ts"] },
	};
	const { next, asked } = await reviewed({
		cuts: [JSON.stringify({ plan_id: "x", slices: [wide] })],
	});
	await next();
	expect(asked("cut")[1]).toContain("src/extra.ts, which the plan never names");
});

it("hands on what was said, for a record of the decision", async () => {
	const { next } = await reviewed({
		planFile: planOf(aChoice("A")),
		decides: ["Files are easier to back up"],
	});
	await next();
	const { text } = await next("Then files it is");
	expect(text).toMatch(/decision record.*A, owner: Files are easier/s);
});

it("clears up its notes once the plan is saved", async () => {
	const { next, repoRoot } = await reviewed();
	await next();
	expect(existsSync(join(repoRoot, ".plans/.draft-time-totals.json"))).toBe(
		false,
	);
});

/** A plan that was cut, then mended. */
const mended = async (telling: Telling = {}) => {
	const desk = await reviewed({ planFile: planOf(aChoice("A")), ...telling });
	await desk.next();
	const text = aPlanFile({ approach: "Mended", decisions: aChoice("A") });
	desk.edits(text);
	return { ...desk, text };
};

it("has a plan that was mended after it was cut approved again", async () => {
	const { next, repoRoot, saw, asked, text } = await mended();
	await next();
	expect(readWords(repoRoot, "time-totals")).toBe(text);
	expect([asked("review").length, asked("change").length]).toEqual([1, 1]);
	expect(saw.map((one) => one.split(":")[0])).toEqual([
		"A",
		"Build this plan?",
		"Build this plan?",
	]);
});

it("keeps what was approved until the mended plan is approved", async () => {
	const { next, repoRoot, text } = await mended({
		decides: ["approve", "approve", "Not yet"],
	});
	await next();
	expect(readWords(repoRoot, "time-totals")).not.toBe(text);
});

it("shows an answer although its decision was dropped", async () => {
	const { next, edits, saw } = await reviewed({
		planFile: planOf(aChoice("A"), aChoice("B")),
		decides: ["Wrong question"],
	});
	await next();
	edits(planOf(aChoice("B")));
	await next("I have dropped it");
	expect(saw[1]).toMatch(
		/^Here is what changes.*\(A\) owner: Wrong question\n\n\(A\) agent, new: I have dropped it$/s,
	);
	expect(saw[2]).toBe("B: Shall I do B?");
});

it("names a Show line that is wrong before any window opens", async () => {
	const { next, windows } = await reviewed({
		planFile: planOf(`${aChoice("A")}\n- Show: package.json:5-9`),
	});
	const { exitCode, text } = await next();
	expect([exitCode, windows()]).toEqual([2, 0]);
	expect(text).toContain("package.json has lines 1 to 1");
});

it("takes the plan's file as well as its name", async () => {
	const { runs, file, isSaved } = await reviewed();
	await runs("approve", file);
	expect(isSaved()).toBe(true);
});

/** A desk in a project whose one check ends so. */
const checking = async (result: string) => {
	const desk = await aPlanningDesk();
	putFile(
		desk.repoRoot,
		"ratchet.config.ts",
		`const run = async () => (${result});\nexport default () => ({ gates: { test: { stage: "test", run } } });\n`,
	);
	return {
		...desk,
		written: () => {
			const path = join(desk.repoRoot, "plans/new-one.md");
			return existsSync(path) ? readFileSync(path, "utf8") : undefined;
		},
	};
};

it("starts a plan with the owner's own words, and never over another", async () => {
	const { runs, written } = await checking("{ passed: true }");
	const first = await runs("start", "new-one", "Add up\n# all");
	const again = await runs("start", "new-one", "Other");
	expect([first.exitCode, again.exitCode, written()]).toEqual([
		0,
		2,
		"# Ask\n\nAdd up\n\\# all\n",
	]);
});

it("starts nothing in a project that fails its own checks", async () => {
	const { runs, written } = await checking(
		`{ passed: false, packet: ${JSON.stringify(aPacket("Bad"))} }`,
	);
	const { exitCode, text } = await runs("start", "new-one", "Add up");
	expect([exitCode, written()]).toEqual([1, undefined]);
	expect(text).toContain("fails its own checks already");
});

it("lists the plans in progress to a session that knows nothing", async () => {
	const { runs } = await reviewed();
	expect((await runs()).text).toContain("In progress: time-totals");
});

it("shows what to do for a command it does not know", async () => {
	const { runs } = await aPlanningDesk();
	expect(await runs("begin")).toEqual({
		exitCode: 2,
		text: expect.stringContaining("ratchet start"),
	});
});
