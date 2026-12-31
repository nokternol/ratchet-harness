const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
const groups = new Set<number>();

for (const signal of signals) {
	const stop = (): void => {
		for (const pid of groups) {
			try {
				process.kill(-pid, "SIGKILL");
			} catch (error) {
				if (
					typeof error !== "object" ||
					error === null ||
					!("code" in error) ||
					error.code !== "ESRCH"
				)
					throw error;
			}
		}
		process.off(signal, stop);
		process.kill(process.pid, signal);
	};
	process.on(signal, stop);
}

process.on("exit", () => {
	for (const pid of groups) {
		try {
			process.kill(-pid, "SIGKILL");
		} catch {
			// Ignore if process already gone
		}
	}
});

export const trackGroup = (pid: number): (() => void) => {
	groups.add(pid);
	return () => groups.delete(pid);
};
