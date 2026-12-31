import { join } from "node:path";
import { expect, it } from "vitest";
import { readPlan } from "../../src/compiler/read-plan.ts";
import { aPlan } from "../support/a-plan.ts";
import { aRepo, putFile, putPlan } from "../support/a-repo.ts";

it("gives back the plan that was saved", () => {
	const root = aRepo();
	putPlan(root, aPlan());
	expect(readPlan(root, "accounts")).toEqual({ ok: true, value: aPlan() });
});

it("names a manifest that is not there", () => {
	const root = aRepo();
	expect(readPlan(root, "accounts")).toEqual({
		ok: false,
		problems: [
			{
				kind: "UNREADABLE",
				where: join(root, ".plans/accounts/manifest.json"),
				message: expect.any(String),
			},
		],
	});
});

it("names every damaged slice", () => {
	const root = aRepo();
	putPlan(root, aPlan());
	putFile(root, ".plans/accounts/slices/login.json", "{");
	putFile(root, ".plans/accounts/slices/logout.json", "{}");
	expect(readPlan(root, "accounts")).toEqual({
		ok: false,
		problems: ["login", "logout"].map((id) => ({
			kind: "UNREADABLE",
			where: join(root, `.plans/accounts/slices/${id}.json`),
			message: expect.any(String),
		})),
	});
});
