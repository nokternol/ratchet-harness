import { expect, it } from "vitest";
import type { ListedTest } from "../../src/core/index.ts";
import { anyTestText } from "../../src/test-writer/any-test-text.ts";
import { runFaults } from "../../src/test-writer/test-faults.ts";

const listed = (assertion: string, passesAlready = false): ListedTest => ({
	name: "adds two times",
	entry: "",
	assertion,
	passesAlready,
});
const faultsIn = (assertion: string, content: string) =>
	anyTestText.faults({ judges: [], tests: [listed(assertion)] }, content);

it.each([
	[
		"Python",
		"self.assertEqual(total(['1h', '30m']), 90)",
		"def test_adds_two_times(self):\n    self.assertEqual(\n        total(['1h', '30m']), 90)\n",
	],
	[
		"Go",
		'require.Equal(t, 90, Total("1h", "30m"))',
		'func TestAddsTwoTimes(t *testing.T) {\n\trequire.Equal(t, 90, Total("1h", "30m"))\n}\n',
	],
	[
		"Rust",
		'assert_eq!(total(&["1h", "30m"]), 90);',
		'#[test]\nfn adds_two_times() {\n    assert_eq!(total(&["1h", "30m"]), 90);\n}\n',
	],
])("knows a listed test written in %s", (_, assertion, content) => {
	expect(faultsIn(assertion, content)).toEqual([]);
});

it("names a test that is not there, and an assertion that differs", () => {
	expect(faultsIn("check(90)", "def test_other():\n  check(91)")).toEqual([
		'No test is called "adds two times"',
		'Missing assertion for "adds two times": check(90)',
	]);
});

it("knows when a whole file passes with nothing built", () => {
	const faults = (passed: boolean, already: boolean) =>
		runFaults([listed("x", already)], { passed }).length;
	expect([
		faults(true, false),
		faults(false, false),
		faults(true, true),
	]).toEqual([1, 0, 0]);
});
