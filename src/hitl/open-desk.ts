import { basename, join } from "node:path";
import type { WebSocket } from "ws";
import { SliceSandbox } from "../execution/index.ts";
import type {
	Decision,
	DeskRequest,
	OpenDesk,
	ShownDecision,
} from "./hitl-types.ts";
import { placesOf } from "./places-of.ts";
import type { HarnessCommand, UiEvent } from "./protocol.ts";
import { readEvent } from "./read-event.ts";
import { servePage } from "./serve-page.ts";

const toDecision = ({
	action,
	text,
}: Extract<UiEvent, { type: "DECIDE" }>): Decision | undefined => {
	if (action === "approve") return { action };
	return text?.trim() ? { action, text } : undefined;
};

const within = async (
	ms: number,
	appeared: Promise<unknown>,
): Promise<boolean> => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<boolean>((resolve) => {
		timer = setTimeout(() => resolve(false), ms);
	});
	const inTime = await Promise.race([appeared.then(() => true), late]);
	clearTimeout(timer);
	return inTime;
};

export const openDesk = async (request: DeskRequest): Promise<OpenDesk> => {
	const { repoRoot, page, files, openWindow, openInEditor } = request;
	const sandbox = new SliceSandbox({
		repoRoot,
		writable: [],
		oracles: [],
		oneWayDoors: [],
	});
	const appeared = Promise.withResolvers<WebSocket>();
	const gone = Promise.withResolvers<void>();
	let closed = false;
	let waiting:
		| {
				readonly id: number;
				readonly title: string;
				readonly settle: (answer: Decision) => void;
		  }
		| undefined;
	let shown = 0;

	const settle = (answer: Decision): void => {
		const asked = waiting;
		waiting = undefined;
		asked?.settle(answer);
	};
	const send = (window: WebSocket, command: HarnessCommand): void =>
		window.send(JSON.stringify(command));

	const findName = async (window: WebSocket, name: string): Promise<void> => {
		const looking = (await request.find?.(name)) ?? [];
		if (!closed)
			send(window, { type: "SHOW_NAME", ...placesOf(name, looking) });
	};

	/** A file that the owner chose, or why it cannot be shown. */
	const asked = ({
		path,
		line,
		toLine = line,
	}: Extract<UiEvent, { type: "REQUEST_FILE" }>): HarnessCommand => {
		const file = sandbox.read(path);
		const opened = { type: "OPEN_FILE", path, asked: true } as const;
		if (!file.ok) return { ...opened, content: "", problem: file.reason };
		if (line === undefined || toLine === undefined)
			return { ...opened, content: file.text };
		const highlight = { fromLine: line, toLine };
		return { ...opened, content: file.text, highlight };
	};

	const hear = (window: WebSocket, event: UiEvent): void => {
		if (event.type === "FIND_NAME") {
			const { name } = event;
			void findName(window, name).catch((error: unknown) => {
				if (closed) return;
				const problem = error instanceof Error ? error.message : String(error);
				const none = { places: [], more: 0 };
				send(window, { type: "SHOW_NAME", name, ...none, problem });
			});
			return;
		}
		if (event.type === "DECIDE") {
			const answer = toDecision(event);
			if (answer && event.id === waiting?.id) settle(answer);
			return;
		}
		if (event.type === "REQUEST_FILE") {
			send(window, asked(event));
			return;
		}
		if (sandbox.read(event.path).ok)
			void openInEditor(join(repoRoot, event.path), event.line).catch(() => {});
	};

	const server = await servePage({
		page,
		onWindow: (window) => {
			window.on("message", (data) => {
				const event = readEvent(data.toString());
				if (event) hear(window, event);
			});
			// A garbled message is an error first, then a close.
			window.on("error", () => window.terminate());
			window.on("close", () => {
				closed = true;
				settle({ action: "closed" });
				void server.close().then(gone.resolve);
			});
			send(window, {
				type: "SET_TREE",
				rootName: basename(repoRoot),
				files: [...files],
			});
			appeared.resolve(window);
		},
	});

	try {
		await openWindow(server.url);
		if (!(await within(request.appearsWithinMs ?? 30_000, appeared.promise)))
			throw new Error("The decision window did not appear");
	} catch (error) {
		await server.close();
		throw error;
	}
	const window = await appeared.promise;

	const show = (command: HarnessCommand): void => {
		if (closed) throw new Error("The window is closed");
		send(window, command);
	};
	return {
		gone: gone.promise,
		show,
		decide: async (decision: ShownDecision) => {
			if (closed) return { action: "closed" };
			settle({ action: "replaced" });
			const answer = Promise.withResolvers<Decision>();
			shown += 1;
			waiting = { id: shown, title: decision.title, settle: answer.resolve };
			show({ type: "SET_DECISION", id: shown, ...decision });
			return answer.promise;
		},
		waitingFor: () => waiting?.title,
		withdraw: (text) => {
			settle({ action: "replaced" });
			show({ type: "WITHDRAW", text });
		},
		shut: async () => {
			if (!closed)
				window.send(JSON.stringify({ type: "SHUTDOWN" }), () => window.close());
			await gone.promise;
		},
	};
};
