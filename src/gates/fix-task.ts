import type { FailurePacket } from "../core/index.ts";

export const formatMinimalFixTask = (
	packet: FailurePacket,
	sourceLine: (file: string, line: number) => string | undefined,
): string => {
	const entries = packet.items.map((item) => {
		const location =
			item.line === undefined ? item.file : `${item.file}:${item.line}`;
		const lines = [`${location} ${item.code}`, item.message];
		if (item.line !== undefined) {
			const source = sourceLine(item.file, item.line)?.trim();
			if (source) lines.push(`> ${source}`);
		}
		if (item.hint) lines.push(`Hint: ${item.hint}`);
		return lines.join("\n");
	});
	const output = [
		`Failures from ${packet.stage}: ${packet.total_count}`,
		...entries,
	];
	if (packet.truncated_count !== 0) {
		output.push(`${packet.truncated_count} more are not shown.`);
	}
	return output.join("\n\n");
};
