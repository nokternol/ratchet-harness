import { expect, it } from "vitest";
import { strongestOf } from "../../src/models/strongest-of.ts";
import type { UserModel } from "../../src/models/user-models.ts";

const request = { system: "s", user: "u" };
const answers = (name: string) => async () => ({ text: name });
const isOut = (name: string) => async (): Promise<never> => {
	throw new Error(`${name}: out of usage`);
};
const aModel = (
	name: string,
	complete: UserModel["client"]["complete"],
	starts: UserModel["starts"] = "T3_ARCHITECTURAL",
): UserModel => ({ name, via: "openai", starts, client: { complete } });

it("asks the last in the list first", async () => {
	const models = [aModel("a", answers("a")), aModel("b", answers("b"))];
	expect(await strongestOf(models).complete(request)).toEqual({ text: "b" });
});

it("asks the next strongest when one gives no answer", async () => {
	const models = [aModel("a", answers("a")), aModel("b", isOut("b"))];
	expect(await strongestOf(models).complete(request)).toEqual({ text: "a" });
});

it("never falls to a model that may not start the hardest work", async () => {
	const weak = aModel("weak", answers("weak"), "T2_INTEGRATION");
	const models = [weak, aModel("a", isOut("a")), aModel("b", isOut("b"))];
	await expect(strongestOf(models).complete(request)).rejects.toThrow(
		"b: out of usage\na: out of usage",
	);
});

it("uses the last in the list when none may start the hardest work", async () => {
	const models = [
		aModel("a", answers("a"), "T1_MECHANICAL"),
		aModel("b", answers("b"), "T2_INTEGRATION"),
	];
	expect(await strongestOf(models).complete(request)).toEqual({ text: "b" });
});
