import { expect, it } from "vitest";
import { progress } from "../../src/cli/progress.ts";
import type { FailureItem } from "../../src/core/index.ts";
import type { TryRecord } from "../../src/execution/index.ts";
import { aSlice } from "../support/a-plan.ts";

const names = ["small", "middle", "large"];
const slices = ["login", "logout", "report"].map((id) => aSlice({ id }));
const [login, logout] = slices as [
	(typeof slices)[number],
	(typeof slices)[number],
];

/** What a build says, on a clock that the test moves. */
const aBuild = () => {
	const lines: string[] = [];
	let at = 0;
	const told = progress({
		slices,
		say: (line) => lines.push(line),
		nameOf: (_, tier) => names[tier] ?? "none",
		now: () => at,
	});
	return {
		told,
		lines,
		after: (seconds: number) => {
			at += seconds * 1000;
			return told;
		},
		last: () => lines.at(-1),
	};
};

const aTry = (given: Partial<TryRecord> = {}): TryRecord => ({
	tier: 0,
	sent: "",
	replies: [],
	result: { passed: true },
	unseen: [],
	took: { model: 0, check: 0 },
	...given,
});
const aFault = (given: Partial<FailureItem> = {}): FailureItem => ({
	stage: "build",
	file: "app/src/login.ts",
	line: 7,
	code: "T",
	message: "it must say hello",
	...given,
});
const failed = (
	count: number,
	given: Partial<FailureItem> = {},
	rest: Partial<TryRecord> = {},
) => {
	const item = aFault(given);
	return aTry({
		result: {
			passed: false,
			packet: {
				stage: item.stage,
				fingerprint: "0123456789abcdef",
				total_count: count,
				truncated_count: 0,
				items: [item],
			},
		},
		next: { kind: "RETRY_SAME_TIER" },
		...rest,
	});
};
const movingUp = {
	next: { kind: "ESCALATE_TIER", reason: "It used all its tries" },
} as const;

it("tells a whole part in a line for each thing that changed", () => {
	const { told, after, lines } = aBuild();
	told.ready(["report"]);
	told.start(login);
	after(180).tried(login, failed(3));
	after(31).tried(login, failed(2));
	after(163).tried(login, failed(1, { stage: "test", line: 9 }, movingUp));
	after(77).tried(login, aTry({ tier: 1 }));
	expect(lines).toEqual([
		"3 parts: 1 done",
		"[1/3] login: small",
		"  1/3 3m 3 faults: build login.ts:7 it must say hello",
		"  2/3 31s 2 faults, first as before",
		"  3/3 3m 1 fault: test login.ts:9 it must say hello; now middle",
		"  1/3 77s passed, 8m in all. 2 done, 1 left",
	]);
});

it("gives a fault in the reply itself no place in the code", () => {
	const { told, last } = aBuild();
	told.start(login);
	const message = "Reply is not valid JSON";
	told.tried(login, failed(1, { file: "login", message }));
	expect(last()).toBe("  1/3 0s 1 fault: Reply is not valid JSON");
});

it.each([
	["a retry", {}, "…"],
	["a move to another model", movingUp, "…; now middle"],
])("cuts only the message of a long line, with %s", (_, next, end) => {
	const { told, last } = aBuild();
	told.start(login);
	told.tried(
		login,
		failed(12, { message: "far\n too  long ".repeat(30) }, next),
	);
	expect(last()?.length).toBeLessThanOrEqual(80);
	expect(last()).toMatch(
		/^ {2}1\/3 0s 12 faults: build login\.ts:7 far too long/,
	);
	expect(last()?.endsWith(end)).toBe(true);
});

it.each([
	["model", "no answer: it is out of allowance; now middle"],
	["check", "the check broke: it is out of allowance; now middle"],
] as const)("says when it was the %s that failed", (from, words) => {
	const { told, last } = aBuild();
	told.start(login);
	const result = { error: "it is out of allowance", from };
	told.tried(login, aTry({ result, ...movingUp }));
	expect(last()).toBe(`  1/3 0s ${words}`);
});

it("does not call a fault the same when another came between", () => {
	const { told, last } = aBuild();
	told.start(login);
	told.tried(login, failed(1));
	told.tried(login, failed(1, { message: "something else" }));
	told.tried(login, failed(1));
	expect(last()).toBe("  3/3 0s 1 fault: build login.ts:7 it must say hello");
});

it("starts each part afresh", () => {
	const { told, last } = aBuild();
	told.start(login);
	told.tried(login, failed(1));
	told.ended("login", { status: "STOPPED", reason: "No more tries" });
	told.start(logout);
	expect(last()).toBe("[2/3] logout: small");
	told.tried(logout, failed(1));
	expect(last()).toBe("  1/3 0s 1 fault: build login.ts:7 it must say hello");
});

it("ends with each part not built, why, and all that waits for it", () => {
	const { told, after, lines } = aBuild();
	told.ready([]);
	told.start(login);
	after(5).tried(login, failed(2));
	told.tried(login, failed(1));
	told.ended("login", { status: "STOPPED", reason: "It used all its tries" });
	told.ended("logout", { status: "SKIPPED", needs: "login" });
	told.ended("report", { status: "SKIPPED", needs: "logout" });
	expect(lines.at(-1)).toBe("  stopped, 5s in all. 0 done, 2 left");
	expect(told.ending(() => "/kept/login")).toEqual([
		"0 of 3 parts built, 5s",
		"Not built: login. It used all its tries",
		"  Last fault: 2 faults: build login.ts:7 it must say hello",
		"  Its code, taken out of the project: /kept/login",
		"  Waiting for it: logout, report",
	]);
});

it("tells of each refused try at the tests, and why", () => {
	const build = aBuild();
	build.told.start(login);
	build.after(16).testTried(
		{
			file: "tests/login.spec.ts",
			writer: 0,
			attempt: 1,
			faults: ['No test is called "A"', 'No test is called "B"'],
		},
		"small",
	);
	expect(build.last()).toBe(
		'  tests 1/3 small 16s, 2 faults: No test is called "A"',
	);
});

it("says once that the tests are written, for all their tries", () => {
	const build = aBuild();
	build.told.start(login);
	build.after(16).testTried(
		{
			file: "tests/login.spec.ts",
			writer: 0,
			attempt: 1,
			faults: ["x"],
		},
		"small",
	);
	build.after(20).testsWritten();
	expect(build.last()).toBe("  its tests written, 36s");
});
