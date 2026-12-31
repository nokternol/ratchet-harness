import type { ShownDecision } from "./page-types.ts";
import { quietGate } from "./quiet-gate.ts";
import { replyBox } from "./reply-box.ts";
import {
	type DecisionLinks,
	type ShownParts,
	showDecision,
} from "./show-decision.ts";
import { nowAt, workingView } from "./working-view.ts";

interface Told {
	readonly links: DecisionLinks;
	readonly now: () => number;
	readonly agree: (id: number) => void;
	readonly reply: (id: number, text: string) => void;
}

/** Words that the owner typed and never sent, and the decision they were for. */
interface Unsent {
	readonly title: string;
	readonly text: string;
}

export interface DecisionPane {
	readonly pane: HTMLElement;
	show(decision: ShownDecision): void;
	/** Takes the answers away, says why, and keeps what they were typing in view. */
	withdraw(why: string): void;
	/** Says what is going on, while nothing waits for them. */
	progress(text: string): void;
	/** Puts the cursor in the reply box. False when nothing waits for a reply. */
	startReply(): boolean;
	/** Whether words that they typed and never sent are in view. */
	holdsWords(): boolean;
	/** What they had typed when the harness went, or nothing when they had no more to hear. */
	lose(): { readonly unsent: string } | undefined;
}

const WAITING_WORDS =
	"Your agent is opening the files. What you need to decide will show here.";

/** One decision at a time, with the reply box and Agree always in view below it. */
export const decisionPane = (
	doc: Document,
	{ links, now, agree, reply }: Told,
): DecisionPane => {
	const pane = doc.createElement("section");
	pane.className = "decision";
	pane.setAttribute("aria-label", "Decision");
	const reading = doc.createElement("div");
	reading.className = "reading";
	reading.tabIndex = 0;
	const first = doc.createElement("p");
	first.className = "hint";
	first.textContent = WAITING_WORDS;
	reading.append(first);
	const toReply = doc.createElement("button");
	toReply.type = "button";
	toReply.className = "to-reply";
	toReply.textContent = "Your agent’s reply is below";
	toReply.hidden = true;
	const status = doc.createElement("p");
	status.setAttribute("role", "status");
	const answers = doc.createElement("div");
	answers.className = "answers";
	pane.append(reading, toReply, status);

	let waiting: { readonly id: number; readonly title: string } | undefined;
	let parts: ShownParts | undefined;
	/** They have answered, and wait for their agent. */
	let isWorking = false;
	let hasRead = false;
	let kept: Unsent | undefined;
	let withdrawnWords = "";
	let clicks = quietGate(now());

	const say = (words: string, isForAll: boolean): void => {
		status.className = isForAll ? "status" : "unseen";
		status.textContent = words;
	};

	const box = replyBox(doc, {
		send: (text) => {
			if (!waiting) return;
			const { id } = waiting;
			answered("");
			startWork("Working on your reply", text);
			working.add("Sent to your agent.");
			reply(id, text);
		},
		change: () => look(),
	});
	const agreeButton = doc.createElement("button");
	agreeButton.type = "button";
	agreeButton.className = "agree";
	agreeButton.textContent = "Agree";
	const hint = doc.createElement("p");
	hint.className = "hint";
	hint.id = "why-not-agree";
	agreeButton.setAttribute("aria-describedby", hint.id);
	const unsentPart = doc.createElement("div");
	unsentPart.className = "unsent";

	const working = workingView(doc, () => nowAt(new Date()));
	const startWork = (title: string, words = ""): void => {
		isWorking = true;
		working.start(title, words);
		reading.replaceChildren(working.element);
		reading.scrollTop = 0;
	};

	/** Why they cannot agree yet, or nothing when they can. */
	const whyNot = (): string => {
		if (box.words()) return "Send or clear your reply before you agree.";
		return hasRead || !parts
			? ""
			: `Read to the end of the ${parts.mustRead.what} to agree.`;
	};

	/** Brings the page in line with what is typed and what is in view. */
	const look = (): void => {
		if (!waiting || !parts) return;
		const { bottom } = reading.getBoundingClientRect();
		hasRead ||= parts.mustRead.end.getBoundingClientRect().bottom <= bottom + 1;
		const { firstNew } = parts;
		toReply.hidden =
			!firstNew || firstNew.getBoundingClientRect().top <= bottom - 32;
		const why = whyNot();
		if (hint.textContent !== why) hint.textContent = why;
		agreeButton.setAttribute("aria-disabled", String(why !== ""));
		box.element.classList.toggle("ready", box.words() !== "");
	};

	const answered = (words: string): void => {
		waiting = undefined;
		answers.remove();
		toReply.hidden = true;
		/** The answers went, and the words kept from an earlier decision with them. */
		const unsent = kept ? `Not sent, about “${kept.title}”: ${kept.text}` : "";
		const all = [words, unsent].filter(Boolean).join(" ");
		say(all, all !== "");
		doc.title = "Waiting for your agent";
	};

	/** Words typed for a decision that has gone. They never go into a new one unasked. */
	const setAside = (): string => {
		const text = box.words();
		if (waiting && text) kept = { title: waiting.title, text };
		box.clear();
		return text;
	};

	const showKept = (): void => {
		unsentPart.replaceChildren();
		if (!kept) return;
		const { title, text } = kept;
		const about = doc.createElement("p");
		about.append(`Not sent, about “${title}”: ${text}`);
		const make = (label: string, act: () => void) => {
			const button = doc.createElement("button");
			button.type = "button";
			button.textContent = label;
			button.addEventListener("click", () => {
				kept = undefined;
				showKept();
				act();
				look();
			});
			return button;
		};
		unsentPart.append(
			about,
			make("Use these words here", () => box.start(text)),
			make("Drop them", () => {}),
		);
	};

	agreeButton.addEventListener("click", () => {
		look();
		/** A click that could not agree does not make the next one wait. */
		if (!waiting || whyNot()) return;
		if (!clicks({ at: now(), held: false })) return;
		const { id } = waiting;
		answered("Agreed.");
		agree(id);
	});
	toReply.addEventListener("click", () => {
		parts?.firstNew?.scrollIntoView({ block: "start" });
		look();
	});
	reading.addEventListener("scroll", look, { passive: true });
	const { ResizeObserver } = doc.defaultView ?? {};
	if (ResizeObserver) new ResizeObserver(look).observe(reading);

	return {
		pane,
		show: (decision) => {
			setAside();
			withdrawnWords = "";
			parts = showDecision(reading, decision, links);
			reading.scrollTop = 0;
			waiting = { id: decision.id, title: decision.title };
			hasRead = false;
			isWorking = false;
			clicks = quietGate(now());
			showKept();
			answers.replaceChildren(unsentPart, box.element, hint, agreeButton);
			pane.append(answers);
			say(`New decision: ${decision.title}`, false);
			doc.title = `Decide: ${decision.title}`;
			look();
		},
		withdraw: (why) => {
			if (!waiting) return;
			const unsent = setAside();
			withdrawnWords = unsent;
			answered(unsent ? `You had not sent: ${unsent}` : "");
			startWork("Your agent is working");
			working.add(why);
		},
		progress: (text) => {
			if (waiting) return;
			if (!isWorking) startWork("Your agent is working");
			working.add(text);
		},
		startReply: () => {
			if (!waiting) return false;
			box.start();
			return true;
		},
		holdsWords: () =>
			box.words() !== "" || withdrawnWords !== "" || kept !== undefined,
		lose: () => {
			if (!waiting && !isWorking) return undefined;
			waiting = undefined;
			isWorking = false;
			return { unsent: box.words() };
		},
	};
};
