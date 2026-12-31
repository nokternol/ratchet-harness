import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { loadPack } from "../../src/cli/load-pack.ts";
import { update } from "../../src/cli/update.ts";
import {
	changesSince,
	compareVersions,
	VERSION,
} from "../../src/cli/version.ts";
import { toolRunner } from "../../src/gates/index.ts";
import { userModels } from "../../src/models/index.ts";
import { aSetup } from "../support/a-gate.ts";
import { aPlanningDesk } from "../support/a-planning-desk.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const root = join(import.meta.dirname, "../..");
const kept = (name: string) =>
	readFileSync(join(root, "tests/fixtures", name), "utf8");
const SKILL = ".claude/skills/ratchet/SKILL.md";
const TEST = { run: ["sh", "-c", "exit 0"] };

/** A project that holds these files, and what init says of it. */
const settingUp = async (files: Readonly<Record<string, string>>) => {
	const { repoRoot, runs } = await aPlanningDesk();
	putFile(repoRoot, "ratchet.json", JSON.stringify({ checks: { test: TEST } }));
	for (const [path, text] of Object.entries(files))
		putFile(repoRoot, path, text);
	return {
		runs,
		...(await runs("init")),
		skill: () => readFileSync(join(repoRoot, SKILL), "utf8"),
	};
};

/** A page that leads to the newest release. */
const releases = async (version: string) => {
	const server = createServer((_, response) =>
		response
			.writeHead(302, { location: `http://x/releases/tag/v${version}` })
			.end(),
	);
	await new Promise<void>((resolve) =>
		server.listen(0, "127.0.0.1", () => resolve()),
	);
	onTestFinished(() => void server.close());
	const address = server.address();
	if (!address || typeof address === "string") throw new Error("No port");
	return `http://127.0.0.1:${address.port}`;
};

it("updates a skill file from 0.1.0, and says what is new since", async () => {
	const { text, skill } = await settingUp({ [SKILL]: kept("skill-0.1.0.txt") });
	expect(text).toContain(`Updated ${SKILL} from 0.1.0`);
	expect(text).toContain("## 0.2.0");
	expect(text).not.toContain("The first version");
	expect(skill()).toContain(`<!-- ratchet ${VERSION} `);
});

it("says no more about changes once the project is up to date", async () => {
	const { runs } = await settingUp({ [SKILL]: kept("skill-0.1.0.txt") });
	const { text } = await runs("init");
	expect(text).toContain(`${SKILL} is up to date`);
	expect(text).not.toContain("## 0.2.0");
});

it("never writes over a skill file that someone changed", async () => {
	const theirs = `${kept("skill-0.1.0.txt")}Always ask Sam first.\n`;
	const { text, skill } = await settingUp({ [SKILL]: theirs });
	expect(text).toContain("was changed by someone here");
	expect(skill()).toBe(theirs);
});

it("leaves a project alone that a newer ratchet set up", async () => {
	const newer = "words\n\n<!-- ratchet 99.0.0 0123456789ab -->\n";
	const { text, skill, runs } = await settingUp({ [SKILL]: newer });
	expect(text).toContain("newer than this ratchet");
	expect(skill()).toBe(newer);
	expect((await runs()).text).toContain("run: ratchet update");
});

it("tells of an old project before any step of a plan", async () => {
	const desk = await aPlanningDesk();
	putFile(desk.repoRoot, SKILL, kept("skill-0.1.0.txt"));
	await desk.reviewed();
	expect(desk.said.join()).toContain("set up with 0.1.0");
});

it("finds settings that no longer point at anything", async () => {
	const { exitCode, text } = await settingUp({
		"ratchet.json": JSON.stringify({
			checks: { test: TEST, licences: { run: ["./scripts/gone"] } },
			advice: [
				{ check: "old-check", say: "Do this" },
				{ check: "licences", say: "Fine" },
				{ check: "test", say: "Fine too" },
			],
			protects: ["scripts/**", "package.json"],
		}),
	});
	expect(exitCode).toBe(1);
	expect(text).toContain('"licences" runs ./scripts/gone');
	expect(text).toContain('for the check "old-check"');
	expect(text).toContain("protects scripts/**");
	expect(text).not.toMatch(/"Fine|protects package\.json/);
});

it("still reads the settings and model list that 0.1.0 could", async () => {
	const repo = aRepo();
	putFile(repo, "ratchet.json", kept("ratchet-0.1.0.json"));
	putFile(repo, "models.json", kept("models-0.1.0.json"));
	const setup = aSetup({ runTool: toolRunner(5000) });
	expect((await loadPack(repo))(setup).checks).toHaveLength(1);
	const models = userModels({
		listPath: join(repo, "models.json"),
		env: { KEY: "x" },
		timeoutMs: 1000,
	});
	expect(models).toHaveLength(4);
});

it("says how to get a newer version, and when there is none", async () => {
	expect((await update(await releases("99.1.0"))).text).toMatch(
		/99\.1\.0 is out[\s\S]*npm install --global https:[\s\S]*ratchet init/,
	);
	expect((await update(await releases(VERSION))).text).toContain("the newest");
	expect(await update("http://127.0.0.1:1")).toMatchObject({ exitCode: 1 });
});

it("orders versions by number", () => {
	expect(compareVersions("1.10.0", "1.9.3")).toBeGreaterThan(0);
	expect(compareVersions("0.1.0", "0.1.0")).toBe(0);
});

it("lists what changed in this very version", () => {
	expect(changesSince("0.0.1").join()).toContain(`## ${VERSION}`);
});
