import { expect, it } from "vitest";
import { readEvent } from "../../src/hitl/read-event.ts";

it.each([
	{ type: "DECIDE", id: 1, action: "approve" },
	{ type: "DECIDE", id: 1, action: "reply", text: "Why?" },
	{ type: "REQUEST_FILE", path: "src/a.ts" },
	{ type: "OPEN_IN_EDITOR", path: "src/a.ts", line: 3 },
])("reads %j", (event) => {
	expect(readEvent(JSON.stringify(event))).toEqual(event);
});

it.each([
	"approve",
	"",
	"null",
	'{"type":"DECIDE"}',
	'{"type":"DECIDE","id":1,"action":"yes"}',
	'{"type":"DECIDE","action":"approve"}',
	'{"type":"SHUTDOWN"}',
])("gives nothing for %j", (text) => {
	expect(readEvent(text)).toBeUndefined();
});
