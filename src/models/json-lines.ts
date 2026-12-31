/** The events a command printed, one to a line. Lines that are not JSON, such as warnings, are left out. */
export const jsonLines = (stdout: string): unknown[] =>
	stdout.split("\n").flatMap((line): unknown[] => {
		try {
			return [JSON.parse(line)];
		} catch {
			return [];
		}
	});
