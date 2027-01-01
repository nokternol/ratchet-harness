import type { LlmClient } from "./contracts.ts";

/** The same model, with a note kept of all that is said to and by it. */
export const listenTo = (model: LlmClient) => {
	const replies: string[] = [];
	let sent: string | undefined;
	let wasCut = false;
	const listened: LlmClient = {
		...model,
		complete: async (request) => {
			sent = request.user;
			const reply = await model.complete(request);
			replies.push(reply.text);
			wasCut ||= reply.isCut === true;
			return reply;
		},
	};
	return { model: listened, replies, sent: () => sent, wasCut: () => wasCut };
};
