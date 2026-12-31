import type { TestTextRules } from "../core/index.ts";

const withoutLayout = (code: string): string =>
	code.replace(/\s+/g, "").replace(/;$/, "");

/** "adds two times" is the same name as test_adds_two_times and TestAddsTwoTimes. */
const lettersOf = (name: string): string =>
	name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** What can be seen in a test file of any language: each listed name, and each assertion word for word. */
export const anyTestText: TestTextRules = {
	faults: ({ tests }, content) => {
		const code = withoutLayout(content);
		const letters = lettersOf(content);
		return tests.flatMap(({ name, assertion }) => [
			...(letters.includes(lettersOf(name))
				? []
				: [`No test is called "${name}"`]),
			...(code.includes(withoutLayout(assertion))
				? []
				: [`Missing assertion for "${name}": ${assertion}`]),
		]);
	},
	isOneAssertion: (code) => code.trim().length > 0,
};
