// Installs the packed harness in an empty folder, as a stranger would, and takes one plan from its ask to an approved cut. The models and the owner's browser are stand-ins. Run before a release: npm run smoke
import { execFileSync, spawn } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, "../..");
const folder = mkdtempSync(join(tmpdir(), "ratchet-smoke-"));
const put = (path, text) => {
	mkdirSync(join(folder, path, ".."), { recursive: true });
	writeFileSync(join(folder, path), text);
};
const slice = {
	id: "sum",
	depends_on: [],
	signals: {
		estimated_file_count: 1,
		touches_external_io: false,
		harm_past_checks: null,
	},
	alm: {
		title: "Add up numbers",
		plain_english_deliverable: "A person can add up a list of numbers.",
		acceptance_criteria: ["Given 1 and 2, the total is 3."],
	},
	harness: {
		allowed_write_globs: ["src/sum.ts"],
		readonly_oracle_paths: ["tests/sum.spec.ts"],
		gates: [],
	},
};
const models = createServer(async (request, response) => {
	let text = "";
	for await (const part of request) text += part;
	const [{ content: system }] = JSON.parse(text).messages;
	const content = system.startsWith("You cut")
		? JSON.stringify({ plan_id: "sum", slices: [slice] })
		: "SOUND";
	response.end(
		JSON.stringify({
			choices: [{ finish_reason: "stop", message: { content } }],
		}),
	);
});
await new Promise((resolve) => models.listen(0, "127.0.0.1", resolve));

const step = (name, passed, detail = "") => {
	console.log(`${passed ? "ok  " : "FAIL"} ${name}`);
	if (!passed) {
		console.log(detail);
		process.exitCode = 1;
	}
};

try {
	const [{ filename }] = JSON.parse(
		execFileSync("npm", ["pack", "--json", "--pack-destination", folder], {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).replace(/^[^[]*(?=\[)/s, ""),
	);
	put("tool/package.json", "{}");
	execFileSync("npm", ["install", "--omit=dev", join(folder, filename)], {
		cwd: join(folder, "tool"),
		stdio: "ignore",
	});
	put("project/package.json", '{ "type": "module" }\n');
	put(
		"project/tsconfig.json",
		`${JSON.stringify({ compilerOptions: { strict: true, module: "NodeNext", noEmit: true, allowImportingTsExtensions: true, skipLibCheck: true, types: [] }, include: ["src", "tests"] }, null, "\t")}\n`,
	);
	put("project/biome.json", '{ "formatter": { "enabled": false } }\n');
	put("project/.gitignore", "node_modules\n");
	put("project/src/one.ts", "export const one = 1;\n");
	put(
		"project/tests/one.spec.ts",
		'import { expect, it } from "vitest";\nimport { one } from "../src/one.ts";\n\nit("is one", () => {\n\texpect(one).toBe(1);\n});\n',
	);
	symlinkSync(join(root, "node_modules"), join(folder, "project/node_modules"));
	execFileSync("git", ["init", "-q"], { cwd: join(folder, "project") });
	put(
		"home/.config/ratchet/models.json",
		JSON.stringify([
			{
				via: "openai",
				name: "stand-in",
				starts: "T3",
				url: `http://127.0.0.1:${models.address().port}/v1`,
				model: "x",
			},
		]),
	);
	/** Stands for the owner's browser, and agrees to all it is shown. */
	put(
		"bin/google-chrome",
		`#!${process.execPath}
const { WebSocket } = require(${JSON.stringify(join(folder, "tool/node_modules/ws"))});
const url = process.argv.find((one) => one.startsWith("--app=")).slice(6);
fetch(url).then((page) => page.text()).then((text) => {
	if (!text.includes("<main>")) process.exit(1);
	const line = new WebSocket(url.replace("http", "ws"), { origin: new URL(url).origin });
	line.onmessage = ({ data }) => {
		const { type, id } = JSON.parse(data);
		if (type === "SET_DECISION") line.send(JSON.stringify({ type: "DECIDE", id, action: "approve" }));
		if (type === "SHUTDOWN") line.close();
	};
});
`,
	);
	chmodSync(join(folder, "bin/google-chrome"), 0o755);

	const ratchet = (...args) =>
		new Promise((resolve) => {
			const child = spawn(
				join(folder, "tool/node_modules/.bin/ratchet"),
				args,
				{
					cwd: join(folder, "project"),
					env: {
						HOME: join(folder, "home"),
						PATH: `${join(folder, "bin")}:${process.env.PATH}`,
					},
				},
			);
			let text = "";
			child.stdout.on("data", (part) => (text += part));
			child.stderr.on("data", (part) => (text += part));
			child.on("close", (code) => resolve({ code, text }));
		});

	const first = await ratchet();
	step(
		"says what to do first",
		first.code === 0 && first.text.includes("ratchet start"),
		first.text,
	);
	const init = await ratchet("init");
	step(
		"sets a project up",
		existsSync(join(folder, "project/.claude/skills/ratchet/SKILL.md")) &&
			init.text.includes("has the tools"),
		init.text,
	);
	const checked = await ratchet("check", "--fresh");
	step(
		"runs the project's own checks",
		checked.text.trim() === "passed",
		checked.text,
	);
	const started = await ratchet("start", "sum", "Add up my numbers");
	step("starts a plan", started.code === 0, started.text);
	put(
		"project/plans/sum.md",
		"# Ask\nAdd up my numbers\n\n# Plan\nOne function.\n\n## Contract\n### src/sum.ts\n```ts\nexport declare const sum: (n: readonly number[]) => number;\n```\n\n## Tests\n### tests/sum.spec.ts\nJudges: src/sum.ts\n#### adds up\n- Then: `expect(sum([1, 2])).toBe(3)`\n\n# Decisions\n### Only whole numbers?\nI would take any number.\n- Show: src/one.ts:1\n",
	);
	const reviewed = await ratchet("next", "sum");
	step(
		"has the plan reviewed",
		reviewed.text.includes("stand-in reviewed the plan"),
		reviewed.text,
	);
	const approved = await ratchet("next", "sum");
	step(
		"shows the owner, then cuts what they approve",
		approved.code === 0 &&
			existsSync(join(folder, "project/.plans/sum/slices/sum.json")),
		approved.text,
	);
	const made = await ratchet("tickets", "sum");
	const picked = await ratchet(
		"pickup",
		".plans/sum/tickets/01-sum.ratchet.json",
	);
	await ratchet("next", "sum-sum");
	const again = await ratchet("next", "sum-sum");
	step(
		"saves a part as a ticket, and starts from it again",
		again.code === 0 &&
			existsSync(join(folder, "project/.plans/sum-sum/slices/sum.json")),
		[made.text, picked.text, again.text].join("\n\n"),
	);
} finally {
	models.close();
	rmSync(folder, { recursive: true, force: true });
}
