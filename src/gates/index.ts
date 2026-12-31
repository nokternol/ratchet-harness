/** Running checks: one run at a time on the machine, and never twice on the same code. */

/** What a language pack needs to turn a tool's report into a result. */
export { BrokenToolError, TimedOutError } from "./broken-tool.ts";
export { checkRepo, configText } from "./check-repo.ts";
export {
	type Command,
	CommandSchema,
	commandCheck,
} from "./command-check.ts";
export { buildFailurePacket } from "./failure-packet.ts";
export { type FoundLine, findLines } from "./find-lines.ts";
export { formatMinimalFixTask } from "./fix-task.ts";
export { gateResult } from "./gate-result.ts";
export * from "./gate-types.ts";
export { projectKey } from "./project-key.ts";
export { readReport } from "./read-report.ts";
export { repoFiles } from "./repo-files.ts";
export { runChecks } from "./run-checks.ts";
export { runForReport } from "./run-for-report.ts";
export { toolRunner } from "./tool-runner.ts";
export { withLock } from "./with-lock.ts";
