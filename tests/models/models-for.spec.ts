import { expect, it } from "vitest";
import { modelsFor } from "../../src/models/models-for.ts";

const models = [
	{ name: "home", starts: "T1_MECHANICAL" },
	{ name: "strong", starts: "T3_ARCHITECTURAL" },
	{ name: "middle", starts: "T2_INTEGRATION" },
] as const;

it.each([
	["T1_MECHANICAL", ["home", "strong", "middle"]],
	["T2_INTEGRATION", ["strong", "middle"]],
	["T3_ARCHITECTURAL", ["strong"]],
] as const)("for %s are %j", (grade, names) => {
	expect(modelsFor(models, grade).map(({ name }) => name)).toEqual(names);
});
