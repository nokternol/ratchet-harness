import { expect, it } from "vitest";
import { z } from "zod";
import { ask, askForText } from "../../src/core/ask.ts";
import { aModel } from "../support/a-model.ts";

const schema = z.object({ text: z.string() });
const json = JSON.stringify({ text: "a" });
const message = { system: "Be brief", user: "Hello" };

it("gives what the reply holds", async () => {
	expect(await ask(aModel(json), message, schema)).toEqual({
		ok: true,
		value: { text: "a" },
		reply: json,
	});
});

it("asks the model for JSON", async () => {
	const model = aModel(json);
	await ask(model, message, schema);
	expect(model.asked).toEqual([{ ...message, jsonMode: true }]);
});

it.each([
	["was cut short", { text: '{"text":', isCut: true }, /length limit/],
	["was cut before it began", { text: "", isCut: true }, /length limit/],
	["is whole and is not JSON", '{"text":', /not valid JSON/],
	["has the wrong shape", '{"text":1}', /expected string/],
])("says why a reply that %s is of no use", async (_, reply, why) => {
	expect(await ask(aModel(reply), message, schema)).toMatchObject({
		ok: false,
		problem: expect.stringMatching(why),
	});
});

it("never uses a cut reply, even one that reads well", async () => {
	const model = aModel({ text: json, isCut: true });
	expect((await ask(model, message, schema)).ok).toBe(false);
});

it("finds the work in a reply with words round it", async () => {
	const model = aModel(`Here it is: ${json}`);
	expect((await ask(model, message, schema)).ok).toBe(true);
});

it("takes no verdict that has words round it", async () => {
	const model = aModel(`I took a guess. ${json}`);
	const answer = await ask(model, message, schema, { isVerdict: true });
	expect(answer.ok).toBe(false);
});

it("gives words as they are", async () => {
	expect(await askForText(aModel("Sound"), message)).toBe("Sound");
});

it("does not pass off a part of some words as the whole", async () => {
	const model = aModel({ text: "Two faults: fir", isCut: true });
	await expect(askForText(model, message)).rejects.toThrow("length limit");
});

it("does not choose between two objects", async () => {
	const model = aModel(`${json} or ${json}`);
	expect((await ask(model, message, schema)).ok).toBe(false);
});
