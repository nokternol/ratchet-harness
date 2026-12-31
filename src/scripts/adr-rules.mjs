// Prints the frontmatter of every decision record. Fails if a record has none, or lacks a status or a rule.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const folder = join(import.meta.dirname, "../../docs/adr");
const records = readdirSync(folder)
	.filter((name) => name.endsWith(".md"))
	.sort()
	.map((name) => {
		const text = readFileSync(join(folder, name), "utf8");
		return { name, front: /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "" };
	});
const incomplete = records.filter(
	({ front }) => !/^status: \S/m.test(front) || !/^rule: \S/m.test(front),
);

console.log("Decisions that bind every plan in this repo:");
for (const { name, front } of records)
	console.log(`\ndocs/adr/${name}\n${front}`);
if (incomplete.length > 0) {
	const names = incomplete.map(({ name }) => name).join(", ");
	console.log(`\nNo status or rule in the frontmatter: ${names}`);
	process.exitCode = 1;
}
