import { randomBytes } from "node:crypto";
import {
	createServer,
	type IncomingMessage,
	type ServerResponse,
} from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer } from "ws";
import type { PageRequest, PageServer } from "./hitl-types.ts";

const makeSecretPath = () => `/${randomBytes(24).toString("base64url")}/`;

const respondWithPage = (
	req: IncomingMessage,
	res: ServerResponse,
	path: string,
	page: string,
) => {
	if (req.url !== path) {
		res.writeHead(404);
		res.end();
		return;
	}
	res.writeHead(200, {
		"content-type": "text/html; charset=utf-8",
		"content-security-policy":
			"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
	});
	res.end(page);
};

const isAllowedUpgrade = (
	req: IncomingMessage,
	origin: string,
	path: string,
	taken: boolean,
) => !taken && req.headers.origin === origin && req.url === path;

const listen = async (server: ReturnType<typeof createServer>) => {
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			server.off("error", reject);
			resolve();
		});
	});
	const address = server.address();
	if (address === null || typeof address === "string") {
		server.close();
		throw new Error("Expected an IP address for the page server.");
	}
	return `http://127.0.0.1:${address.port}`;
};

export const servePage = async (request: PageRequest): Promise<PageServer> => {
	const path = makeSecretPath();
	const server = createServer((req, res) =>
		respondWithPage(req, res, path, request.page),
	);
	const wss = new WebSocketServer({ noServer: true });
	const origin = await listen(server);
	let taken = false;

	server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
		// A caller that hangs up early must not stop the harness.
		socket.on("error", () => socket.destroy());
		if (!isAllowedUpgrade(req, origin, path, taken)) {
			socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
			socket.destroy();
			return;
		}
		taken = true;
		wss.handleUpgrade(req, socket, head, (window) => {
			request.onWindow(window);
		});
	});

	let closing: Promise<void> | undefined;
	const close = () => {
		closing ??= new Promise<void>((resolve) => {
			for (const client of wss.clients) client.terminate();
			server.closeAllConnections();
			wss.close(() => {
				server.close(() => resolve());
			});
		});
		return closing;
	};

	return { url: `${origin}${path}`, close };
};
