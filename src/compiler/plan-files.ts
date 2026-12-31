import { join } from "node:path";
import { z } from "zod";
import { PLANS_FOLDER } from "../core/index.ts";

const plainName = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const PlanIdSchema = plainName;

/** What manifest.json holds. The slices are in files of their own. */
export const ManifestSchema = z.strictObject({
	plan_id: PlanIdSchema,
	receipt_sha256: z.string().regex(/^[a-f0-9]{64}$/),
	execution_order: z.array(plainName).min(1),
});
export type Manifest = z.infer<typeof ManifestSchema>;

/** The folder that holds every plan. */
export const plansFolder = (repoRoot: string): string =>
	join(repoRoot, PLANS_FOLDER);

/** The manifest's path inside one plan's folder. */
export const MANIFEST_FILE = "manifest.json";

/** The approved plan in its own words, inside one plan's folder. */
export const WORDS_FILE = "plan.md";

/** The folder of slice files, inside one plan's folder. */
export const SLICES_FOLDER = "slices";

/** One slice's path inside its plan's folder. */
export const sliceFile = (sliceId: string): string =>
	join(SLICES_FOLDER, `${sliceId}.json`);
