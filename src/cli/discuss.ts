import { tellWindow } from "../hitl/index.ts";
import type { Draft, PlanDecision } from "../planning/index.ts";

export type OwnerSays =
	| { readonly kind: "agreed" }
	| { readonly kind: "said"; readonly text: string }
	/** The window went, or another decision took this one's place. */
	| { readonly kind: "gone" };

const REPLY = "reply: ";

const inTalk = ({ from, text }: Draft["talk"][number]): string =>
	from === "owner" ? `You: ${text}` : `Agent: ${text}`;

/** A decision's words, and all that was said about it since. What was said about one that is gone comes first. */
const withTalk = (
	{ title, text }: Pick<PlanDecision, "title" | "text">,
	{ talk, unseen }: Talk,
): string =>
	[
		...unseen.map((one) => `About "${one.title}". ${inTalk(one)}`),
		text,
		...talk.filter((one) => one.title === title).map(inTalk),
	].join("\n\n");

interface Talk {
	readonly talk: Draft["talk"];
	/** Talk that the owner has not had in view, about decisions that will not be asked again. */
	readonly unseen: Draft["talk"];
}

/** Puts one decision to the owner, with what it rests on beside it, and waits for as long as they need. */
export const putToOwner = async (
	socketPath: string,
	decision: Pick<PlanDecision, "title" | "text" | "shows">,
	{
		place,
		plan,
		version,
		...talk
	}: Talk & {
		readonly place: string;
		readonly plan: string;
		/** Changes with any word of what an agreement would cover. */
		readonly version: string;
	},
): Promise<OwnerSays> => {
	for (const file of decision.shows) {
		const shown = await tellWindow(socketPath, ["file", file]);
		if (shown && !shown.ok)
			throw new Error(
				`"${decision.title}" cannot show ${file}: ${shown.text}. Mend its Show line`,
			);
	}
	const reply = await tellWindow(socketPath, [
		"decide",
		decision.title,
		withTalk(decision, talk),
		place,
		plan,
		version,
	]);
	if (!reply?.ok) return { kind: "gone" };
	if (reply.text === "approve") return { kind: "agreed" };
	return reply.text.startsWith(REPLY)
		? { kind: "said", text: reply.text.slice(REPLY.length) }
		: { kind: "gone" };
};
