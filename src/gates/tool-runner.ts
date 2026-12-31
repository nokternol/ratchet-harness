import { spawn } from "node:child_process";
import { BrokenToolError, TimedOutError } from "./broken-tool.ts";
import type { RunTool } from "./gate-types.ts";
import { trackGroup } from "./track-group.ts";

export const toolRunner =
	(timeoutMs: number): RunTool =>
	(command) =>
		new Promise((resolve, reject) => {
			const env = {
				...(process.env.PATH === undefined ? {} : { PATH: process.env.PATH }),
				...(process.env.HOME === undefined ? {} : { HOME: process.env.HOME }),
				CI: "1",
				...command.env,
			};
			const child = spawn(command.tool, [...command.args], {
				cwd: command.cwd,
				env,
				stdio: ["pipe", "pipe", command.withErrors ? "pipe" : "ignore"],
				detached: true,
			});
			const untrack =
				child.pid === undefined ? () => {} : trackGroup(child.pid);
			let stdout = "";
			let stopped = false;
			let isFull = false;
			const timeout = setTimeout(() => {
				stopped = true;
				if (child.pid) {
					process.kill(-child.pid, "SIGKILL");
				}
			}, timeoutMs);
			child.stdin?.on("error", () => {
				// The program can close stdin before reading all the input.
			});
			child.stdin?.end(command.input);
			for (const stream of [child.stdout, child.stderr]) {
				stream?.setEncoding("utf8");
				stream?.on("data", (chunk: string) => {
					if (isFull) return;
					stdout += chunk;
					isFull = stdout.length >= (command.mostOutput ?? Infinity);
					if (isFull && child.pid) process.kill(-child.pid, "SIGKILL");
				});
			}
			child.on("error", (error) => {
				clearTimeout(timeout);
				untrack();
				reject(
					new BrokenToolError(
						command.tool,
						`it could not start: ${error.message}`,
					),
				);
			});
			child.on("close", (exitCode, signal) => {
				clearTimeout(timeout);
				untrack();
				if (isFull) resolve({ exitCode: 0, stdout });
				else if (stopped) {
					reject(
						new TimedOutError(
							command.tool,
							`it was stopped after ${timeoutMs} ms`,
						),
					);
				} else if (signal) {
					reject(
						new BrokenToolError(command.tool, `it was ended by ${signal}`),
					);
				} else {
					resolve({ exitCode: exitCode ?? 1, stdout });
				}
			});
		});
