import type { Ending } from "./command-types.ts";
import { compareVersions, VERSION } from "./version.ts";

export const HOME = "https://github.com/nokternol/ratchet-harness";
export const INSTALL = `npm install --global ${HOME}/releases/latest/download/ratchet-harness.tgz`;

/** The newest version, from where its page leads. */
export const newest = async (
	home: string,
	withinMs = 10_000,
): Promise<string | undefined> => {
	try {
		const page = await fetch(`${home}/releases/latest`, {
			redirect: "manual",
			signal: AbortSignal.timeout(withinMs),
		});
		const place = page.headers.get("location") ?? "";
		return /\/v(\d+\.\d+\.\d+)$/.exec(place)?.[1];
	} catch {
		return undefined;
	}
};

/** Says how to get the newest version. It installs nothing itself. */
export const update = async (home = HOME): Promise<Ending> => {
	const latest = await newest(home);
	if (latest && compareVersions(latest, VERSION) <= 0)
		return {
			exitCode: 0,
			text: `ratchet ${VERSION} is the newest. If this project was set up with an older one, run: ratchet init`,
		};
	return {
		exitCode: latest ? 0 : 1,
		text: [
			latest
				? `This is ratchet ${VERSION}, and ${latest} is out.`
				: `This is ratchet ${VERSION}. The newest version could not be looked up. See ${HOME}/releases`,
			"1. Wait for any ratchet run or open decision window to end, in every project.",
			`2. Ask the owner, then run: ${INSTALL}`,
			"3. In each project that uses it, run: ratchet init. It updates the skill files, and says what is new and what to do.",
			"4. The owner starts a new session with their agent, so that it reads the new skill file.",
			"Plans, settings and model lists are kept.",
		].join("\n"),
	};
};
