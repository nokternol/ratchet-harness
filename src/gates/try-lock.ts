import { createServer } from "node:net";
import { lockPath } from "./lock-path.ts";

export const tryLock = (name: string): Promise<(() => void) | undefined> =>
	new Promise((resolve, reject) => {
		const server = createServer();
		const connections = new Set<import("node:net").Socket>();
		server.on("connection", (connection) => {
			connections.add(connection);
			connection.once("close", () => connections.delete(connection));
		});
		server.once("error", (error: NodeJS.ErrnoException) => {
			if (error.code === "EADDRINUSE") resolve(undefined);
			else reject(error);
		});
		server.listen(lockPath(name), () => {
			server.removeAllListeners("error");
			resolve(() => {
				for (const connection of connections) connection.destroy();
				server.close();
			});
		});
	});
