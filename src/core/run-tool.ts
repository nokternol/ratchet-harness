export type ToolCommand = {
	/** The program's path. */
	readonly tool: string;
	readonly args: readonly string[];
	readonly cwd: string;
	/** What the program reads from its standard input. */
	readonly input?: string;
	/** Adds what it prints as errors to its output. */
	readonly withErrors?: boolean;
	/** The most output wanted, in characters. The program is stopped once it has given this much. */
	readonly mostOutput?: number;
	/** Set for it, besides the few that every tool is given. */
	readonly env?: Readonly<Record<string, string>>;
};

/** What a tool that ran to its end gave back. */
export type ToolRun = { readonly exitCode: number; readonly stdout: string };

/** Runs a program to its end. Throws BrokenToolError when it cannot. */
export type RunTool = (command: ToolCommand) => Promise<ToolRun>;
