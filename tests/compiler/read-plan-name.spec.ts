import { expect, it } from "vitest";
import { readPlan } from "../../src/compiler/read-plan.ts";
import { aPlan } from "../support/a-plan.ts";
import { aRepo, putPlan } from "../support/a-repo.ts";

it.each(["../.plans/accounts", "Two words", ""])(
	"refuses to read the plan ID '%s'",
	(plan_id) => {
		const root = aRepo();
		putPlan(root, aPlan());
		expect(readPlan(root, plan_id)).toEqual({
			ok: false,
			problems: [
				{ kind: "UNREADABLE", where: "plan_id", message: expect.any(String) },
			],
		});
	},
);
