import { z } from "zod";

/** What a model's JSON reply holds, or what is wrong with it in words the model can act on. */
export type ReplyReading<T> =
	| { readonly ok: true; readonly value: T }
	| { readonly ok: false; readonly problem: string };

/** Many models put JSON in a code block even when asked not to. */
const withoutFence = (reply: string): string =>
	/^```(?:json)?\s*\n([\s\S]*?)\n?```$/i.exec(reply.trim())?.[1] ?? reply;

/** The one object in a reply that has words round it. Only for work that the gates judge: a verdict with words round it may be taking itself back. */
export const objectIn = (reply: string): string =>
	reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1);

export const readReply = <T>(
	reply: string,
	schema: z.ZodType<T>,
): ReplyReading<T> => {
	let json: unknown;
	try {
		json = JSON.parse(withoutFence(reply));
	} catch {
		return { ok: false, problem: "Reply is not valid JSON" };
	}
	const result = schema.safeParse(json);
	return result.success
		? { ok: true, value: result.data }
		: { ok: false, problem: z.prettifyError(result.error) };
};
