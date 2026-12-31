import { expect, it } from "vitest";
import { writePlan } from "../../src/compiler/write-plan.ts";
import { aPlan } from "../support/a-plan.ts";
import { aRepo } from "../support/a-repo.ts";

it.each(["../escape", "Two words", ""])(
	"refuses the plan ID '%s'",
	(plan_id) => {
		expect(writePlan(aRepo(), aPlan({ plan_id }))).toEqual([
			{ kind: "UNREADABLE", where: "plan_id", message: expect.any(String) },
		]);
	},
);
