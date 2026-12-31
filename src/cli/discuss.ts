import { placeIn, tellWindow } from "../hitl/index.ts";
import type { Draft, PlanDecision } from "../planning/index.ts";

export type OwnerSays =
	| { readonly kind: "agreed" }
	| { readonly kind: "said"; readonly text: string }
	/** The window went, or another decision took this one's place. */
	| { readonly kind: "gone" };

const REPLY = "reply: ";

interface Talk {
	/** All that was said about this plan, in order. */
	readonly talk: Draft["talk"];
	/** How much of the talk the owner has had in view. */
	readonly seen: number;
	/** The titles that will still be asked. Talk about them waits until then. */
	readonly toAsk: readonly string[];
}

/** What was said about this decision, and what the owner has not yet seen about any that is gone. */
const talkBeside = (title: string, { talk, seen, toAsk }: Talk) =>
	talk.flatMap(({ title: about, from, text }, index) => {
		const isUnseen = index >= seen;
		if (about !== title && (!isUnseen || toAsk.includes(about))) return [];
		return {
			...{ from, text },
			...(about !== title && { about }),
			...(isUnseen && from === "agent" && { isNew: true }),
		};
	});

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
	const { shows } = decision;
	/** The first is opened again at the end, so that it is the one in view. */
	for (const file of [...shows, ...shows.slice(0, shows.length > 1 ? 1 : 0)]) {
		const shown = await tellWindow(socketPath, ["file", file]);
		if (shown && !shown.ok)
			throw new Error(
				`"${decision.title}" cannot show ${file}: ${shown.text}. Mend its Show line`,
			);
	}
	const reply = await tellWindow(socketPath, [
		"decide",
		decision.title,
		decision.text,
		place,
		plan,
		version,
		JSON.stringify({
			talk: talkBeside(decision.title, talk),
			shows: shows.map(placeIn),
		}),
	]);
	if (!reply?.ok) return { kind: "gone" };
	if (reply.text === "approve") return { kind: "agreed" };
	return reply.text.startsWith(REPLY)
		? { kind: "said", text: reply.text.slice(REPLY.length) }
		: { kind: "gone" };
};
