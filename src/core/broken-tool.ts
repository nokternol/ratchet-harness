/** A tool whose result cannot be trusted. It is never a pass, and no model is asked to mend it. */
export class BrokenToolError extends Error {
	readonly tool: string;
	readonly reason: string;

	constructor(tool: string, reason: string) {
		super(`${tool}: ${reason}`);
		this.tool = tool;
		this.reason = reason;
		this.name = "BrokenToolError";
	}
}

/** The tool was stopped because it ran for too long. A busy machine can cause this, so it is worth one more try. */
export class TimedOutError extends BrokenToolError {}
