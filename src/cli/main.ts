#!/usr/bin/env node
import { homedir } from "node:os";
import { join } from "node:path";
import { ratchet } from "./ratchet.ts";

const place = {
	repoRoot: process.cwd(),
	cacheFolder: join(homedir(), ".cache", "ratchet"),
	lockName: "gates",
	timeoutMs: 10 * 60_000,
	modelList: join(homedir(), ".config", "ratchet", "models.json"),
	env: process.env,
};
const { exitCode, text } = await ratchet(
	process.argv.slice(2),
	place,
	console.log,
);
console.log(text);
process.exitCode = exitCode;
