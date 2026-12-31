import type { Socket } from "node:net";
import { onTestFinished } from "vitest";
import { WebSocket } from "ws";
import { z } from "zod";

const Shown = z.object({ type: z.literal("SET_DECISION"), id: z.number() });

/** Connects to a page's address as its window would. Gives nothing when it is turned away. */
export const aWindow = async (
	url: string,
	{ origin = new URL(url).origin }: { readonly origin?: string } = {},
) => {
	const socket = new WebSocket(url.replace("http:", "ws:"), { origin });
	const heard: unknown[] = [];
	const waiting = new Set<() => void>();
	let gone = false;
	const wake = () => {
		for (const look of waiting) look();
	};
	socket.on("message", (data) => {
		heard.push(JSON.parse(String(data)));
		wake();
	});
	socket.on("close", () => {
		gone = true;
		wake();
	});
	onTestFinished(() => socket.terminate());
	const opened = await new Promise<boolean>((resolve) => {
		socket.on("open", () => resolve(true));
		socket.on("error", () => resolve(false));
	});
	if (!opened) return undefined;

	const until = (done: () => boolean) =>
		new Promise<void>((resolve) => {
			const look = () => {
				if (!done()) return;
				waiting.delete(look);
				resolve();
			};
			waiting.add(look);
			look();
		});
	/** The decision in view, which a real page sends back with its answer. */
	const inView = (): number =>
		heard.reduce<number>((id, one) => Shown.safeParse(one).data?.id ?? id, 0);
	return {
		/** All it has been told, once there are this many messages. */
		async hears(count: number) {
			await until(() => heard.length >= count);
			return heard;
		},
		/** Ends once it has been asked for this many decisions. */
		isAsked: (count: number) =>
			until(
				() =>
					heard.filter((one) => JSON.stringify(one).includes("SET_DECISION"))
						.length >= count,
			),
		says: (event: object) =>
			socket.send(JSON.stringify({ id: inView(), ...event })),
		saysText: (text: string) => socket.send(text),
		leaves: () => socket.close(),
		/** Sends bytes that are no message at all. */
		saysGarbage() {
			const { _socket: raw } = socket as unknown as { _socket: Socket };
			raw.write(Buffer.from([0xff, 0xff, 0xff, 0xff]));
		},
		/** Ends once the server has let it go. */
		isLetGo: () => until(() => gone),
	};
};
