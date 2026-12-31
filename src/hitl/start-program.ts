import { spawn } from "node:child_process";
import type { Program } from "./hitl-types.ts";

export const startProgram = (program: Program): Promise<void> =>
	new Promise((resolve, reject) => {
		const child = spawn(program.command, program.args, {
			detached: true,
			stdio: "ignore",
		});
		child.once("error", (error) => {
			reject(error);
		});
		child.once("spawn", () => {
			child.unref();
			resolve();
		});
	});
