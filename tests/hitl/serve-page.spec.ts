import { connect } from "node:net";
import { expect, it, onTestFinished, vi } from "vitest";
import { servePage } from "../../src/hitl/serve-page.ts";
import { aWindow } from "../support/a-window.ts";

const aServer = async () => {
	const onWindow = vi.fn();
	const server = await servePage({ page: "<p>Decide</p>", onWindow });
	onTestFinished(() => server.close());
	return { ...server, server, onWindow };
};

it("serves the page as HTML", async () => {
	const { url } = await aServer();
	const response = await fetch(url);
	expect([response.headers.get("content-type"), await response.text()]).toEqual(
		[expect.stringContaining("text/html"), "<p>Decide</p>"],
	);
});

it("listens on this computer only", async () => {
	const { url } = await aServer();
	expect(new URL(url).hostname).toBe("127.0.0.1");
});

it("has a new secret in each address", async () => {
	const paths = [await aServer(), await aServer()].map(
		({ url }) => new URL(url).pathname,
	);
	expect(new Set(paths.filter((path) => path.length > 20)).size).toBe(2);
});

it.each(["/", "/guess/"])("has nothing at %s", async (path) => {
	const { url } = await aServer();
	expect((await fetch(new URL(path, url))).status).toBe(404);
});

it("takes the window that comes from its own page", async () => {
	const { url, onWindow } = await aServer();
	await aWindow(url);
	expect(onWindow).toHaveBeenCalledOnce();
});

it("turns away another site", async () => {
	const { url } = await aServer();
	expect(await aWindow(url, { origin: "http://evil.test" })).toBeUndefined();
});

it("turns away a window without the secret", async () => {
	const { url } = await aServer();
	expect(await aWindow(new URL("/guess/", url).href)).toBeUndefined();
});

it("turns away a second window", async () => {
	const { url } = await aServer();
	await aWindow(url);
	expect(await aWindow(url)).toBeUndefined();
});

it("stays closed to others once its window has left", async () => {
	const { url } = await aServer();
	const window = await aWindow(url);
	window?.leaves();
	await window?.isLetGo();
	expect(await aWindow(url)).toBeUndefined();
});

it("lets its window go when it closes", async () => {
	const { url, server } = await aServer();
	const window = await aWindow(url);
	await server.close();
	await expect(window?.isLetGo()).resolves.toBeUndefined();
});

it("is gone once it is closed", async () => {
	const { url, server } = await aServer();
	await server.close();
	await expect(fetch(url)).rejects.toThrow();
});

/** Sends these exact bytes to the server, and waits until it hangs up. */
const sendRaw = (url: string, text: string) =>
	new Promise<string>((resolve, reject) => {
		const socket = connect(Number(new URL(url).port), "127.0.0.1", () =>
			socket.write(text),
		);
		let heard = "";
		socket.on("data", (data) => {
			heard += String(data);
		});
		socket.on("error", reject);
		socket.on("close", () => resolve(heard));
	});

it.each([
	["a page", "Connection: close"],
	["a connection", "Connection: Upgrade\r\nUpgrade: websocket"],
])(
	"outlives an address that cannot be read, asking for %s",
	async (_, header) => {
		const { url } = await aServer();
		const { origin, host } = new URL(url);
		await sendRaw(
			url,
			`GET // HTTP/1.1\r\nHost: ${host}\r\nOrigin: ${origin}\r\n${header}\r\n\r\n`,
		);
		expect((await fetch(url)).status).toBe(200);
	},
);

it("cannot be reached at any other address of this computer", async () => {
	const { url } = await aServer();
	await expect(fetch(url.replace("127.0.0.1", "127.0.0.2"))).rejects.toThrow();
});
