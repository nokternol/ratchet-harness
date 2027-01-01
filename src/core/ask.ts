import type { z } from "zod";
import type { LlmClient, ModelReply } from "./contracts.ts";
import { type ReplyReading, readReply } from "./read-reply.ts";

type Message = Pick<Parameters<LlmClient["complete"]>[0], "system" | "user">;
export type Answer<T> = ReplyReading<T> & { readonly reply: string };

const CUT =
	"The reply was cut off at the model's length limit. Answer with less";

/** The one object in a reply that has words round it. */
const objectIn = (reply: string): string =>
	reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1);

const read = <T>(
	{ text, isCut }: ModelReply,
	schema: z.ZodType<T>,
	isVerdict: boolean,
): ReplyReading<T> =>
	isCut
		? { ok: false, problem: CUT }
		: readReply(isVerdict ? text : objectIn(text), schema);

/** Sends a message and reads the JSON that comes back. Everything that a model is asked goes through here or askForText. */
export const ask = async <T>(
	model: LlmClient,
	message: Message,
	schema: z.ZodType<T>,
	/** Work is judged by the gates, so words round it do no harm. Words round a verdict may be taking it back. */
	{ isVerdict = false } = {},
): Promise<Answer<T>> => {
	const reply = await model.complete({ ...message, jsonMode: true });
	return { ...read(reply, schema, isVerdict), reply: reply.text };
};

/** Sends a message and gives the words that come back, whole. */
export const askForText = async (
	model: LlmClient,
	message: Message,
): Promise<string> => {
	const { text, isCut } = await model.complete(message);
	if (isCut) throw new Error(CUT);
	return text;
};
