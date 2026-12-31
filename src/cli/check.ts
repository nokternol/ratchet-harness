import { checkRepo, type GateResult } from "../gates/index.ts";
import { loadPack } from "./load-pack.ts";

export const check = async (
	place: Omit<Parameters<typeof checkRepo>[0], "packFor">,
): Promise<GateResult> =>
	checkRepo({ ...place, packFor: await loadPack(place.repoRoot) });
