import { expect, it } from "vitest";
import { runDiagnosticTriage } from "../../src/ratchet/diagnostic-triage.ts";
import { TRIAGE_PROMPT } from "../../src/ratchet/triage-prompt.ts";
import { aModel } from "../support/a-model.ts";
import { aPacket } from "../support/a-packet.ts";

const verdict = { cause: "MODEL_CEILING", reason: "It was shown everything" };
const sound = JSON.stringify(verdict);
const triage = (model: ReturnType<typeof aModel>) =>
	runDiagnosticTriage({
		model,
		work: "Add up the prices",
		shown: "export type Money = number;",
		failures: [aPacket("first"), aPacket("second")],
	});

it("gives the cause", async () => {
	expect(await triage(aModel(sound))).toEqual(verdict);
});

it("asks once, for JSON", async () => {
	const model = aModel(sound);
	await triage(model);
	expect(model.asked).toEqual([
		{ system: TRIAGE_PROMPT, user: expect.any(String), jsonMode: true },
	]);
});

it("shows the work, what the model saw, then each failure in order", async () => {
	const model = aModel(sound);
	await triage(model);
	expect(model.asked[0]?.user).toMatch(
		/Add up the prices[\s\S]*export type Money[\s\S]*Failure first[\s\S]*Failure second/,
	);
});

it.each([
	["is not JSON", "It is stuck"],
	["names an unknown cause", JSON.stringify({ cause: "BAD_LUCK" })],
	["lacks a part", JSON.stringify({ cause: "MODEL_CEILING" })],
])("asks again when the reply %s", async (_, reply) => {
	expect(await triage(aModel(reply, sound))).toEqual(verdict);
});

it("says what was wrong when it asks again", async () => {
	const model = aModel(JSON.stringify({ cause: "MODEL_CEILING" }), sound);
	await triage(model);
	expect(model.asked[1]?.user).toMatch(/Add up the prices[\s\S]*reason/);
});

it("gives nothing after two replies it cannot read", async () => {
	expect(await triage(aModel("no", "still no"))).toBeUndefined();
});
