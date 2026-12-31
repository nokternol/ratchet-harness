import { expect, it } from "vitest";
import { judgeVerdict } from "../../src/ratchet/judge-verdict.ts";

const files = ["src/money.ts", "src/login.ts", "src/shown.ts", ".env"];
const limits = {
	writable: ["src/login.ts", "src/page.ts"],
	oracles: ["tests/login.spec.ts", "tests/other.spec.ts"],
	oneWayDoors: ["**/package.json", "src/routes/[id]/auth.ts"],
	shown: ["src/shown.ts"],
	fileExists: (path: string) => files.includes(path),
	isIgnored: (path: string) => path === ".env",
};
const missing = (...missing_paths: string[]) =>
	judgeVerdict(
		{ cause: "MISSING_CONTEXT", missing_paths, reason: "It guessed" },
		limits,
	);
const wider = (paths: string[], crosses_one_way_door = false) =>
	judgeVerdict(
		{
			cause: "SCOPE_TOO_NARROW",
			additional_write_globs: paths,
			crosses_one_way_door,
			reason: "It needs more",
		},
		limits,
	);

it("shows a file that was missing", () => {
	expect(missing("src/money.ts")).toEqual({
		kind: "PATCH_AND_RETRY_SAME_TIER",
		patch: { kind: "SHOW_FILES", paths: ["src/money.ts"] },
	});
});

it("shows only the files that are there and new", () => {
	expect(missing("src/gone.ts", "src/shown.ts", "src/money.ts")).toMatchObject({
		patch: { paths: ["src/money.ts"] },
	});
});

it.each([".env", "src/gone.ts", "src/shown.ts", "../secret.ts", "/etc/passwd"])(
	"moves up when all that is missing is %s",
	(path) => {
		const anyFile = {
			...limits,
			fileExists: (p: string) => p !== "src/gone.ts",
		};
		expect(
			judgeVerdict(
				{ cause: "MISSING_CONTEXT", missing_paths: [path], reason: "r" },
				anyFile,
			).kind,
		).toBe("ESCALATE_TIER");
	},
);

it("lets the slice write one more file, there or not", () => {
	expect(wider(["src/money.ts", "src/new.ts"])).toEqual({
		kind: "PATCH_AND_RETRY_SAME_TIER",
		patch: { kind: "WIDEN_SCOPE", paths: ["src/money.ts", "src/new.ts"] },
	});
});

it.each([
	"src/**",
	"src/",
	"../a.ts",
	"src/login.ts",
	"./ratchet.config.ts",
	"tests/./login.spec.ts",
])("moves up when the only wider scope is %s", (path) => {
	expect(wider([path]).kind).toBe("ESCALATE_TIER");
});

it.each([
	["a one-way door", "package.json"],
	["a one-way door in a hidden folder", ".tools/package.json"],
	["the harness's own settings", "ratchet.config.ts"],
	["a one-way door with brackets in its name", "src/routes/[id]/auth.ts"],
	["a file that git ignores", ".env"],
	["its own test", "tests/login.spec.ts"],
	["another slice's test", "tests/other.spec.ts"],
])("stops, naming the file, when the wider scope reaches %s", (_, path) => {
	expect(wider(["src/money.ts", path])).toEqual({
		kind: "ABORT",
		reason: expect.stringContaining(path),
	});
});

it("stops when the model says it is a one-way door", () => {
	expect(wider(["src/money.ts"], true)).toEqual({
		kind: "ABORT",
		reason: expect.stringMatching(/src\/money\.ts.*It needs more/),
	});
});

it("stops when a test is wrong, and says how", () => {
	expect(
		judgeVerdict(
			{
				cause: "ORACLE_DEFECT",
				oracle_path: "tests/login.spec.ts",
				contradiction: "It wants 1 and 2",
			},
			limits,
		),
	).toEqual({
		kind: "ABORT",
		reason: expect.stringMatching(/tests\/login\.spec\.ts.*It wants 1 and 2/),
	});
});

it("moves up when the work is beyond the model", () => {
	expect(
		judgeVerdict({ cause: "MODEL_CEILING", reason: "Too hard" }, limits),
	).toEqual({ kind: "ESCALATE_TIER", reason: "Too hard" });
});

it("names the files when it moves up for want of a usable mend", () => {
	expect(missing("src/gone.ts")).toEqual({
		kind: "ESCALATE_TIER",
		reason: expect.stringContaining("src/gone.ts"),
	});
});

it("names the pattern when it moves up for want of a usable scope", () => {
	expect(wider(["src/**"])).toEqual({
		kind: "ESCALATE_TIER",
		reason: expect.stringContaining("src/**"),
	});
});
