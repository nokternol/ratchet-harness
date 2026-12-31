import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { onTestFinished } from "vitest";

/** A server that always answers this way, and remembers what it was asked. With no answer it stays silent. */
export const aModelServer = async (answer?: {
	readonly status?: number;
	readonly body: string;
}) => {
	const asked: {
		path: string | undefined;
		headers: IncomingHttpHeaders;
		body: unknown;
	}[] = [];
	const server = createServer(async (request, response) => {
		let text = "";
		for await (const chunk of request) text += String(chunk);
		asked.push({
			path: request.url,
			headers: request.headers,
			body: JSON.parse(text),
		});
		if (answer) response.writeHead(answer.status ?? 200).end(answer.body);
	});
	await new Promise<void>((resolve) =>
		server.listen(0, "127.0.0.1", () => resolve()),
	);
	onTestFinished(() => {
		server.closeAllConnections();
		server.close();
	});
	const { port } = server.address() as AddressInfo;
	return { url: `http://127.0.0.1:${port}/v1`, asked };
};
