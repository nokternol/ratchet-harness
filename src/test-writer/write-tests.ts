import {
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import {
	type Advice,
	adviceOn,
	type FailurePacket,
	type ListedFile,
	objectIn,
	readReply,
	standingAdvice,
	type TestTextRules,
} from "../core/index.ts";
import { BrokenToolError } from "../gates/index.ts";
import { anyTestText } from "./any-test-text.ts";
import { onlyPassTooSoon, runFaults } from "./test-faults.ts";
import type {
	TestList,
	WriteTestsRequest,
	Written,
} from "./test-writer-types.ts";

export const MAX_TRIES = 3;
const ReplySchema = z.object({ content: z.string() });

const SYSTEM_PROMPT = `You write a single test file to match the given contract, test language, and test entries.
Write it as the best engineers in this language would, with the test tools that the files beside it use. Turn each test's name into the form that the language needs, and keep its words. Copy each assertion exactly.
This one file is all that you can add. The files beside it in the repo are listed.
Reply with a JSON object of the form {"content": "<the whole file>"}.`;

const flat = (text: string): string => text.replace(/\s+/g, " ").trim();

/** Puts a stand-in for each contract file that is not built yet, and names them. One that an earlier run left holds nothing but the contract, and is made anew, as this version may need another. */
const ensureContracts = (
	repoRoot: string,
	contracts: ReadonlyMap<string, string>,
	standIn: NonNullable<TestTextRules["standIn"]> = (_, contract) => contract,
): string[] => {
	const made = [...contracts].filter(([path, text]) => {
		const fullPath = join(repoRoot, path);
		if (!existsSync(fullPath)) return true;
		const there = flat(readFileSync(fullPath, "utf8"));
		return [text, standIn(path, text)].some((one) => flat(one) === there);
	});
	for (const [path, text] of made) {
		const fullPath = join(repoRoot, path);
		mkdirSync(dirname(fullPath), { recursive: true });
		writeFileSync(fullPath, standIn(path, text));
	}
	return made.map(([path]) => path);
};

const formatGateFaults = (
	packet: FailurePacket,
	advice: readonly Advice[] = [],
): string[] => {
	const header = `${packet.stage} check failed (${packet.fingerprint})`;
	if (packet.items.length === 0) {
		return [header];
	}
	return [
		header,
		...packet.items.map(
			(item) =>
				`${item.file}${item.line !== undefined ? `:${item.line}` : ""} ${item.code}: ${item.message}${item.hint ? ` (${item.hint})` : ""}`,
		),
		...adviceOn(advice, [packet]),
	];
};

/** Puts the plan's contracts in place, laid out as the project wants. A fault in one is the plan's, so no test can mend it. */
const putContracts = async ({
	repoRoot,
	list,
	check,
	testText,
}: WriteTestsRequest): Promise<string | undefined> => {
	const made = ensureContracts(repoRoot, list.contracts, testText?.standIn);
	if (made.length === 0) return undefined;
	const result = await check(made);
	if (result.passed) return undefined;
	for (const path of made) rmSync(join(repoRoot, path), { force: true });
	return `The plan's contract does not pass its checks: ${formatGateFaults(result.packet).join("\n")}`;
};

const adviceFor = ({ advice = [], model }: WriteTestsRequest) => [
	...advice,
	...(model.advice ?? []),
];

const checkWrittenFile = async (
	request: WriteTestsRequest,
	listed: ListedFile,
	content: string,
): Promise<string[]> => {
	const staticFaults = (request.testText ?? anyTestText).faults(
		listed,
		content,
	);
	if (staticFaults.length > 0) {
		return staticFaults;
	}

	const gate = await request.check([request.file]);
	if (!gate.passed) {
		return formatGateFaults(gate.packet, adviceFor(request));
	}

	try {
		const runs = await request.runTests(request.file);
		return runFaults(listed.tests, runs);
	} catch (error) {
		/** A file that does not load is the writer's to mend. */
		if (error instanceof BrokenToolError) return [error.message];
		throw error;
	}
};

const MOST_FILES_LISTED = 200;

/** The files in the same top folder, such as every helper under tests. */
const filesBeside = (file: string, repoFiles: readonly string[]): string[] => {
	const [top] = file.split("/");
	return repoFiles
		.filter((path) => path.split("/")[0] === top)
		.slice(0, MOST_FILES_LISTED);
};

const buildBasePrompt = (
	file: string,
	list: TestList,
	listed: ListedFile,
	repoFiles: readonly string[],
	advice: readonly string[],
): string => {
	const contracts = [...list.contracts.entries()]
		.map(([path, text]) => `### ${path}\n${text}`)
		.join("\n\n");
	const entries = listed.tests
		.map((test) => `### ${test.name}\n${test.entry}`)
		.join("\n\n");

	return [
		`Write the test file: ${file}`,
		"## Files beside it",
		filesBeside(file, repoFiles).join("\n"),
		"## Contracts",
		contracts,
		"## Test language",
		list.language,
		"## Test entries",
		entries,
		...(advice.length > 0 ? ["## Advice", ...advice] : []),
	].join("\n\n");
};

const buildRetryPrompt = (
	basePrompt: string,
	lastReply: string,
	faults: readonly string[],
): string =>
	[basePrompt, "## Last reply", lastReply, "## Faults", faults.join("\n")].join(
		"\n\n",
	);

/** A test file on trial. It is taken away unless it is kept, and one that somebody else put there is never touched. */
class Attempt {
	private readonly path: string;
	private isOurs = false;

	constructor(path: string) {
		this.path = path;
	}

	write(content: string): void {
		mkdirSync(dirname(this.path), { recursive: true });
		writeFileSync(this.path, content, { flag: this.isOurs ? "w" : "wx" });
		this.isOurs = true;
	}

	keep(): void {
		this.isOurs = false;
	}

	end(): void {
		if (this.isOurs) rmSync(this.path, { force: true });
	}
}

/** The faults of the last try. None once the file is as listed. */
const writeUntilFaithful = async (
	request: WriteTestsRequest,
	listed: ListedFile,
	attempt: Attempt,
): Promise<string[]> => {
	const basePrompt = buildBasePrompt(
		request.file,
		request.list,
		listed,
		await request.repoFiles(),
		standingAdvice(adviceFor(request)),
	);
	let user = basePrompt;
	let faults: string[] = [];
	for (let tries = 0; tries < MAX_TRIES; tries += 1) {
		const tell = () =>
			request.onTry?.({ file: request.file, attempt: tries + 1, faults });
		let reply: string;
		try {
			reply = await request.model.complete({
				system: SYSTEM_PROMPT,
				user,
				jsonMode: true,
			});
		} catch (error) {
			/** Asking the same model again would not help, but another may do it. */
			faults = [error instanceof Error ? error.message : String(error)];
			tell();
			return faults;
		}
		const reading = readReply(objectIn(reply), ReplySchema);
		if (reading.ok) {
			attempt.write(reading.value.content);
			const earlier = faults;
			faults = await checkWrittenFile(request, listed, reading.value.content);
			tell();
			const isStuck = onlyPassTooSoon(faults) && onlyPassTooSoon(earlier);
			if (faults.length === 0 || isStuck) return faults;
		} else {
			faults = [reading.problem];
			tell();
		}
		user = buildRetryPrompt(basePrompt, reply, faults);
	}
	return faults;
};

/** Has a model write a listed test file, checks it, and retries with faults up to three tries. */
export const writeTests = async (
	request: WriteTestsRequest,
): Promise<Written> => {
	const listed = request.list.files.get(request.file);
	if (!listed) {
		return { ok: false, problem: `No test listing for ${request.file}` };
	}

	const broken = await putContracts(request);
	if (broken) return { ok: false, problem: broken, isPlans: true };

	const testFullPath = join(request.repoRoot, request.file);
	if (existsSync(testFullPath)) {
		const existing = readFileSync(testFullPath, "utf8");
		const faults = await checkWrittenFile(request, listed, existing);
		/** Tests that pass now were built for by an earlier run that stopped part way. */
		if (faults.length === 0 || onlyPassTooSoon(faults)) return { ok: true };
		return {
			ok: false,
			problem: `${request.file}: ${faults.join("\n")}\nThe file was there before this run. If an earlier version of this plan wrote it, delete it and run again`,
		};
	}

	const attempt = new Attempt(testFullPath);
	try {
		const faults = await writeUntilFaithful(request, listed, attempt);
		if (faults.length === 0) attempt.keep();
		if (faults.length === 0) return { ok: true };
		const problem = `${request.file}: ${faults.join("\n")}`;
		return onlyPassTooSoon(faults)
			? {
					ok: false,
					problem: `${problem}\nIf that is right, give the test a line in the plan: "Passes already: why"`,
					isPlans: true,
				}
			: { ok: false, problem };
	} finally {
		attempt.end();
	}
};
