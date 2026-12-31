import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { compareVersions, VERSION } from "./version.ts";

/** All an agent is told outside the command itself, so that little here can go out of date. The blank line keeps Biome from calling it badly laid out. */
const WORDS = `---

name: ratchet
description: Plans a software change with its owner, then has cheap models build it. Use for a new feature, any change that needs a plan, or to pick up a ticket that ratchet made. Not for small edits.
---

Run \`ratchet\` in the project's folder and do what it prints. It names each next step.

To build from a ticket, save its text or its file in a new file outside git, then run \`ratchet pickup <that file>\`.

\`ratchet next\` waits for the owner, and \`ratchet run\` builds, so run those in the background and carry on when they end.

If there is no \`ratchet\` command, it is not installed on this computer. Tell the owner, and ask if you may install it. The README at https://github.com/nokternol/ratchet-harness says how. Do not install anything else of that name.
`;

const markOf = (words: string): string =>
	createHash("sha256").update(words).digest("hex").slice(0, 12);

/** The version that wrote the file, and a mark that shows whether anyone has changed it since. */
const MARK = /\n<!-- ratchet (\d+\.\d+\.\d+) ([a-f0-9]{12}) -->\n$/;
const SKILL = `${WORDS}\n<!-- ratchet ${VERSION} ${markOf(WORDS)} -->\n`;

/** The file as the first version wrote it, before there were marks. */
const FIRST = { version: "0.1.0", mark: "3b6abea53ec4" };

/** Where Claude Code looks, then where other agents do. */
const PLACES = [
	".claude/skills/ratchet/SKILL.md",
	".agents/skills/ratchet/SKILL.md",
];

const readSkill = (
	file: string,
): { readonly version: string; readonly isTheirs: boolean } | undefined => {
	if (!existsSync(file)) return undefined;
	const text = readFileSync(file, "utf8");
	const [whole, version, mark] = MARK.exec(text) ?? [];
	if (!whole || !version)
		return { version: FIRST.version, isTheirs: markOf(text) !== FIRST.mark };
	return {
		version,
		isTheirs: markOf(text.slice(0, -whole.length)) !== mark,
	};
};

/** The version that this project was last set up with. Nothing when it never was. */
export const projectVersion = (repoRoot: string): string | undefined =>
	PLACES.flatMap((path) => readSkill(join(repoRoot, path))?.version ?? [])
		.sort(compareVersions)
		.at(-1);

const putSkill = (repoRoot: string, path: string): string => {
	const file = join(repoRoot, path);
	const held = readSkill(file);
	if (held && compareVersions(held.version, VERSION) > 0)
		return `${path} is from ${held.version}, which is newer than this ratchet, so it was left alone. Run: ratchet update`;
	if (held?.isTheirs)
		return `${path} was changed by someone here, so it was left alone. Bring in what is new with the owner, and keep this last line as it is, so that you are not asked again:\n\n${SKILL}`;
	if (held && readFileSync(file, "utf8") === SKILL)
		return `${path} is up to date`;
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, SKILL);
	return held ? `Updated ${path} from ${held.version}` : `Made ${path}`;
};

/** Tells agents in this project about the harness, without writing over anyone's own words. */
export const putSkills = (repoRoot: string): string[] =>
	PLACES.map((path) => putSkill(repoRoot, path));
