import { rmSync } from "node:fs";
import {
	createConnection,
	createServer,
	type Server,
	type Socket,
} from "node:net";
import { z } from "zod";

const WordsSchema = z.array(z.string());
const ReplySchema = z.object({ ok: z.boolean(), text: z.string() });
export type DriverReply = z.infer<typeof ReplySchema>;

/** One line from the other side, or what it said before it went. Both sides stay connected, so each can tell when the other goes. */
const lineFrom = (line: Socket): Promise<string> =>
	new Promise((resolve, reject) => {
		let said = "";
		line.setEncoding("utf8");
		line.on("data", (part: string) => {
			said += part;
			if (said.includes("\n")) resolve(said);
		});
		line.once("close", () => resolve(said));
		line.once("error", reject);
	});

/** Tells the open window something, from another program. Gives nothing when no window is open. */
export const tellWindow = async (
	socketPath: string,
	words: readonly string[],
): Promise<DriverReply | undefined> => {
	const line = createConnection(socketPath);
	try {
		await new Promise<void>((resolve, reject) => {
			line.once("connect", resolve);
			line.once("error", reject);
		});
	} catch {
		return undefined;
	}
	line.write(`${JSON.stringify(words)}\n`);
	const reply = await lineFrom(line).catch(() => "");
	line.destroy();
	if (!reply.endsWith("\n"))
		return { ok: false, text: "The window went away before it replied" };
	return ReplySchema.parse(JSON.parse(reply));
};

/** Whether a window is open and answers on this line. */
export const isLive = async (socketPath: string): Promise<boolean> => {
	const line = createConnection(socketPath);
	const live = await new Promise<boolean>((resolve) => {
		line.once("connect", () => resolve(true));
		line.once("error", () => resolve(false));
	});
	line.destroy();
	return live;
};

export const refuseSecondWindow = async (socketPath: string): Promise<void> => {
	if (await isLive(socketPath))
		throw new Error(
			"A decision window is open for this project already. Close it first",
		);
};

const bind = (server: Server, socketPath: string): Promise<void> =>
	new Promise((resolve, reject) => {
		server.once("error", reject);
		server.listen(socketPath, () => {
			server.off("error", reject);
			resolve();
		});
	});

/** What a command does. `connected` says whether its driver is still there to be told. */
export type Act = (
	words: readonly string[],
	connected: () => boolean,
) => Promise<string>;

/** Lets other programs of this user drive the window while it is open. */
export const listenToDriver = async (
	socketPath: string,
	act: Act,
): Promise<{ readonly close: () => void }> => {
	/** Those that have asked for nothing yet. */
	const silent = new Set<Socket>();
	const answer = async (line: Socket): Promise<DriverReply> => {
		try {
			const words = WordsSchema.parse(JSON.parse(await lineFrom(line)));
			silent.delete(line);
			return { ok: true, text: await act(words, () => !line.destroyed) };
		} catch (error) {
			return {
				ok: false,
				text: error instanceof Error ? error.message : String(error),
			};
		}
	};
	const server = createServer((line) => {
		silent.add(line);
		line.on("error", () => line.destroy());
		line.on("close", () => silent.delete(line));
		void answer(line).then((reply) => line.end(`${JSON.stringify(reply)}\n`));
	});
	try {
		await bind(server, socketPath);
	} catch {
		/** A harness that was killed leaves its line behind. */
		await refuseSecondWindow(socketPath);
		rmSync(socketPath, { force: true });
		await bind(server, socketPath);
	}
	return {
		close: () => {
			server.close();
			for (const line of silent) line.destroy();
		},
	};
};
