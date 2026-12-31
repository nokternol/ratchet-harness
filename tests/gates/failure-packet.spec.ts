import { expect, it } from "vitest";
import { buildFailurePacket } from "../../src/gates/failure-packet.ts";
import { fingerprintOf } from "../../src/gates/fingerprint.ts";
import { aFailure } from "../support/a-failure.ts";

const onLines = (count: number) =>
	Array.from({ length: count }, (_, index) =>
		aFailure({ line: index + 1, message: `Fault ${index + 1}` }),
	);

it.each([
	{ count: 15, shown: 15, left: 0 },
	{ count: 17, shown: 15, left: 2 },
])(
	"shows $shown of $count and counts the other $left",
	({ count, shown, left }) => {
		expect(buildFailurePacket("build", onLines(count))).toEqual({
			stage: "build",
			fingerprint: fingerprintOf(onLines(count)),
			total_count: count,
			truncated_count: left,
			items: onLines(shown),
		});
	},
);

it("sorts the failures and drops repeats", () => {
	const [first = aFailure(), second = aFailure()] = onLines(2);
	expect(buildFailurePacket("build", [second, first, second]).items).toEqual([
		first,
		second,
	]);
});
