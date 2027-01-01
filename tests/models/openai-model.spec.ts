import { expect, it } from "vitest";
import { openAiModel } from "../../src/models/openai-model.ts";
import { aModelServer } from "../support/a-model-server.ts";

const saying = (content: string | null, finish_reason = "stop") => ({
	body: JSON.stringify({ choices: [{ message: { content }, finish_reason }] }),
});
const modelAt = (
	url: string,
	{
		timeoutMs = 5_000,
		key_env = "HOME_KEY",
		settings = {} as Record<string, number>,
	} = {},
) =>
	openAiModel(
		{
			via: "openai",
			name: "home",
			starts: "T1_MECHANICAL",
			model: "small",
			url,
			key_env,
			settings,
		},
		{ env: { HOME_KEY: "abc" }, timeoutMs },
	);
const message = { system: "Be brief", user: "Hello" };

it("gives the text of the answer", async () => {
	const { url } = await aModelServer(saying("Hi there"));
	expect(await modelAt(url).complete(message)).toEqual({ text: "Hi there" });
});

it("asks for one steady answer from the listed model", async () => {
	const { url, asked } = await aModelServer(saying("Hi"));
	await modelAt(url).complete(message);
	expect(asked).toMatchObject([
		{
			path: "/v1/chat/completions",
			body: {
				model: "small",
				temperature: 0,
				messages: [
					{ role: "system", content: "Be brief" },
					{ role: "user", content: "Hello" },
				],
			},
		},
	]);
});

it("sends the settings that the model's maker advises", async () => {
	const { url, asked } = await aModelServer(saying("Hi"));
	const settings = { temperature: 0.6, top_k: 20 };
	await modelAt(url, { settings }).complete(message);
	expect(asked).toMatchObject([{ body: { model: "small", ...settings } }]);
});

it("finds the server when its address ends with a slash", async () => {
	const { url, asked } = await aModelServer(saying("Hi"));
	await modelAt(`${url}/`).complete(message);
	expect(asked[0]?.path).toBe("/v1/chat/completions");
});

it("asks for JSON when JSON is wanted", async () => {
	const { url, asked } = await aModelServer(saying("{}"));
	await modelAt(url).complete({ ...message, jsonMode: true });
	expect(asked[0]?.body).toMatchObject({
		response_format: { type: "json_object" },
	});
});

it("does not speak of JSON otherwise", async () => {
	const { url, asked } = await aModelServer(saying("Hi"));
	await modelAt(url).complete(message);
	expect(asked[0]?.body).not.toHaveProperty("response_format");
});

it("sends the key from the variable the list names", async () => {
	const { url, asked } = await aModelServer(saying("Hi"));
	await modelAt(url).complete(message);
	expect(asked[0]?.headers.authorization).toBe("Bearer abc");
});

it("refuses to start when that variable is not set", () => {
	expect(() => modelAt("http://a.test", { key_env: "LOST_KEY" })).toThrow(
		"LOST_KEY",
	);
});

it.each([
	["an error", { status: 500, body: "out of memory" }],
	["an error that holds an answer", { status: 500, ...saying("Hi") }],
	["an empty answer", saying("")],
	["no text", saying(null)],
	["something else", { body: "<html>" }],
])("fails by the model's name when the server gives %s", async (_, answer) => {
	const { url } = await aModelServer(answer);
	await expect(modelAt(url).complete(message)).rejects.toThrow("home");
});

it("gives up on a server that stays silent", async () => {
	const { url } = await aModelServer();
	const asking = modelAt(url, { timeoutMs: 100 }).complete(message);
	await expect(asking).rejects.toThrow("home");
});

it("says what the server said was wrong", async () => {
	const { url } = await aModelServer({ status: 500, body: "out of memory" });
	await expect(modelAt(url).complete(message)).rejects.toThrow("out of memory");
});

it("limits how long an answer may be", async () => {
	const { url, asked } = await aModelServer(saying("Hi"));
	await modelAt(url).complete(message);
	expect(asked[0]?.body).toMatchObject({ max_tokens: 8192 });
});

it.each([
	["what there is of an answer", "Hi th", "Hi th"],
	["nothing for an answer that never began", "", ""],
	["nothing for an answer with no text", null, ""],
])("hands on %s when the limit cuts it short", async (_, content, given) => {
	const { url } = await aModelServer(saying(content, "length"));
	expect(await modelAt(url).complete(message)).toEqual({
		text: given,
		isCut: true,
	});
});

it("fails by the model's name when an answer ends for another reason", async () => {
	const { url } = await aModelServer(saying("Hi", "content_filter"));
	await expect(modelAt(url).complete(message)).rejects.toThrow("home");
});
