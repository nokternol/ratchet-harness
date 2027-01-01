/** The gates passed and failed on the very same code, so neither answer can be trusted. Each failure is `file: message`. */
export class UnreliableCheckError extends Error {
	constructor(failures: readonly string[]) {
		super(`the same code passed once and failed once:\n${failures.join("\n")}`);
	}
}
