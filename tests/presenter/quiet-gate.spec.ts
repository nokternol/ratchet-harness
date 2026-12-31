import { expect, it } from "vitest";
import { quietGate } from "../../packages/presenter/src/quiet-gate.ts";

const press = (at: number) => ({ at, held: false });
const holding = (at: number) => ({ at, held: true });

it("takes a press one second after opening", () => {
	expect(quietGate(5000)(press(6000))).toBe(true);
});

it("ignores a press sooner than that", () => {
	expect(quietGate(5000)(press(5999))).toBe(false);
});

it("ignores a press that follows typing", () => {
	const counts = quietGate(0);
	counts(press(2000));
	counts(press(2300));
	expect(counts(press(3299))).toBe(false);
});

it("starts the wait again after a press it ignored", () => {
	const counts = quietGate(0);
	expect([900, 1899, 2899].map((at) => counts(press(at)))).toEqual([
		false,
		false,
		true,
	]);
});

it("ignores a held key", () => {
	expect(quietGate(0)(holding(5000))).toBe(false);
});

it("starts the wait again after a held key", () => {
	const counts = quietGate(0);
	counts(holding(5000));
	expect(counts(press(5999))).toBe(false);
});
