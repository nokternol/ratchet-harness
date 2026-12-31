import { createConnection } from "node:net";
import { lockPath } from "./lock-path.ts";

export const lockReleased = (name: string): Promise<void> =>
	new Promise((resolve) => {
		const connection = createConnection(lockPath(name));
		connection.once("error", () => resolve());
		connection.once("close", () => resolve());
	});
