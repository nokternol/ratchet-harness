import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PlanIdSchema } from "../compiler/index.ts";
import { PLAN_GUIDANCE } from "../planning/index.ts";
import { check } from "./check.ts";
import type { Ending, Place } from "./command-types.ts";
import { newerVersion } from "./newer-version.ts";
import { ownGuidance } from "./own-guidance.ts";
import { planFile } from "./plan-place.ts";

/** Makes a plan file from the owner's own words, and says how to plan. A project that fails its own checks is refused now, before anyone spends time or money: no build in it could pass. */
export const start = async (
	name: string,
	ask: string,
	place: Place,
): Promise<Ending> => {
	const { repoRoot } = place;
	if (!PlanIdSchema.safeParse(name).success)
		return {
			exitCode: 2,
			text: `Use only small letters, numbers and hyphens in the name: not ${name}`,
		};
	const file = planFile(name);
	if (existsSync(join(repoRoot, file)))
		return {
			exitCode: 2,
			text: `${file} is there already. Carry on with: ratchet next ${name}`,
		};
	const checked = await check({ ...place, fresh: false });
	if (!checked.passed)
		return {
			exitCode: 1,
			text: `This project fails its own checks already, so nothing built in it could pass. Mend these with the owner first, then run this again. ratchet check lists them in full:\n\n${checked.packet.items
				.map(({ stage, file, message }) => `${stage}: ${file}: ${message}`)
				.join("\n")}`,
		};
	mkdirSync(join(repoRoot, "plans"), { recursive: true });
	/** A # at the start of a line would end the ask early. */
	const words = ask.replaceAll(/^(?=#)/gm, "\\");
	writeFileSync(join(repoRoot, file), `# Ask\n\n${words}\n`);
	return {
		exitCode: 0,
		text: `Made ${file}, which holds the owner's words.\n\n${PLAN_GUIDANCE}${ownGuidance(repoRoot, "plan")}\n\nThen run: ratchet next ${name}\nAnother model reviews the plan then, which can take some minutes.${await newerVersion(place)}`,
	};
};
