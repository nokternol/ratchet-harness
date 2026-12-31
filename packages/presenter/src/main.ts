import { startPage } from "./start-page.ts";

const root = document.querySelector("main");
if (!root) throw new Error("The page has no main part");

const socket = new WebSocket(location.href.replace(/^http/, "ws"));

startPage({
	root,
	link: {
		send: (event) => socket.send(JSON.stringify(event)),
		onCommand: (hear) =>
			socket.addEventListener("message", ({ data }) => hear(JSON.parse(data))),
		onLost: (hear) => socket.addEventListener("close", () => hear()),
	},
	now: () => performance.now(),
	close: () => window.close(),
});
