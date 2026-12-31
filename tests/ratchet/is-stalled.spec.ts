import { expect, it } from "vitest";
import { isStalled } from "../../src/ratchet/is-stalled.ts";
import { aPacket } from "../support/a-packet.ts";

it.each([
	["the same failure comes twice", [aPacket("a"), aPacket("a")]],
	["an earlier failure comes back", [aPacket("a"), aPacket("b"), aPacket("a")]],
	[
		"three in one stage are no fewer",
		[aPacket("a"), aPacket("b"), aPacket("c")],
	],
	[
		"three in one stage grow",
		[
			aPacket("a", { count: 2 }),
			aPacket("b", { count: 3 }),
			aPacket("c", { count: 4 }),
		],
	],
	[
		"three are no fewer after a better start",
		[
			aPacket("a", { count: 9 }),
			aPacket("b", { count: 2 }),
			aPacket("c", { count: 2 }),
			aPacket("d", { count: 2 }),
		],
	],
])("is stalled when %s", (_, failures) => {
	expect(isStalled(failures)).toBe(true);
});

it.each([
	["nothing has failed", []],
	["it has failed once", [aPacket("a")]],
	["it has failed in two ways", [aPacket("a"), aPacket("b")]],
	[
		"there are fewer failures",
		[
			aPacket("a", { count: 3 }),
			aPacket("b", { count: 3 }),
			aPacket("c", { count: 2 }),
		],
	],
	[
		"it has failed only twice in a later stage",
		[
			aPacket("a"),
			aPacket("b", { stage: "test" }),
			aPacket("c", { stage: "test" }),
		],
	],
	[
		"there were fewer failures before there were more",
		[
			aPacket("a", { count: 3 }),
			aPacket("b", { count: 1 }),
			aPacket("c", { count: 3 }),
		],
	],
	[
		"it reached a later stage",
		[aPacket("a"), aPacket("b"), aPacket("c", { stage: "test", count: 8 })],
	],
])("is not stalled when %s", (_, failures) => {
	expect(isStalled(failures)).toBe(false);
});
