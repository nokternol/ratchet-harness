import { expect, it } from "vitest";
import { adviceOn, standingAdvice } from "../../src/core/index.ts";
import { aPacket } from "../support/a-packet.ts";

const lint = {
	...aPacket("Bad", { stage: "lint" }),
	items: [{ stage: "lint", file: "a", code: "noAny", message: "No any here" }],
};

it.each([
	["its check fails", { check: "lint" }, true],
	["another check fails", { check: "test" }, false],
	["a failure's code holds its words", { contains: "noAny" }, true],
	["a failure's message holds its words", { contains: "any here" }, true],
	["only the check fits", { check: "lint", contains: "tabs" }, false],
])("when %s", (_, when, isSent) => {
	const said = adviceOn([{ ...when, say: "Use unknown" }], [lint]);
	expect(said).toEqual(isSent ? ["Use unknown"] : []);
});

it("keeps what is always sent apart", () => {
	const all = [{ say: "Be brief" }, { check: "lint", say: "Tidy" }];
	expect([standingAdvice(all), adviceOn(all, [lint])]).toEqual([
		["Be brief"],
		["Tidy"],
	]);
});
