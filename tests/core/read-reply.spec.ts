import { expect, it } from "vitest";
import { z } from "zod";
import { objectIn, readReply } from "../../src/core/read-reply.ts";

const schema = z.object({ text: z.string() });
const json = JSON.stringify({ text: "a ``` b" });

it.each([
	["bare JSON", json],
	["JSON in a code block", `\`\`\`json\n${json}\n\`\`\``],
	["a code block with no name", `\n\`\`\`\n${json}\n\`\`\`\n`],
])("reads %s", (_, reply) => {
	expect(readReply(reply, schema)).toEqual({
		ok: true,
		value: { text: "a ``` b" },
	});
});

it.each([
	["words round the JSON", `Here it is: ${json}`],
	["words before a code block", `Here it is:\n\`\`\`json\n${json}\n\`\`\``],
	["JSON that was cut short", '{"text":'],
])("does not read %s", (_, reply) => {
	expect(readReply(reply, schema)).toEqual({
		ok: false,
		problem: "Reply is not valid JSON",
	});
});

it.each([
	["words round it", `I took a guess. ${json} Not run.`],
	["words before a code block", `Here it is:\n\`\`\`json\n${json}\n\`\`\``],
])("finds the one object with %s", (_, reply) => {
	expect(objectIn(reply)).toBe(json);
});

it("does not choose between two objects", () => {
	expect(readReply(objectIn(`${json} or ${json}`), schema).ok).toBe(false);
});
