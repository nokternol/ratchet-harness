// Publishes this version: a release on GitHub that holds the built package under a name that never changes, so that one address always gives the newest. Needs the gh command, signed in, and the commit pushed.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, "../..");
const run = (tool, ...args) =>
	execFileSync(tool, args, {
		cwd: root,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "inherit"],
	}).trim();
const { version } = JSON.parse(readFileSync(join(root, "package.json")));
const stop = (why) => {
	console.error(why);
	process.exit(1);
};

const notes = readFileSync(join(root, "CHANGELOG.md"), "utf8")
	.split(/^(?=## )/m)
	.find((part) => part.startsWith(`## ${version}\n`));
if (!notes) stop(`CHANGELOG.md says nothing of ${version}`);
if (run("git", "status", "--porcelain")) stop("Commit your changes first");
run("git", "fetch", "--quiet");
const commit = run("git", "rev-parse", "HEAD");
if (commit !== run("git", "rev-parse", "@{upstream}"))
	stop("Push this commit first");

const folder = mkdtempSync(join(tmpdir(), "ratchet-release-"));
try {
	run("npm", "run", "build");
	run("npm", "pack", "--pack-destination", folder);
	const file = join(folder, "ratchet-harness.tgz");
	renameSync(join(folder, `ratchet-harness-${version}.tgz`), file);
	const about = notes.replace(/^.*\n/, "").trim();
	console.log(
		run(
			"gh",
			...["release", "create", `v${version}`, file],
			...["--target", commit, "--title", version, "--notes", about],
		),
	);
} finally {
	rmSync(folder, { recursive: true, force: true });
}
