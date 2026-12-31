/** Turning an ask into a plan its owner has agreed to. Holds the words that teach an agent each step. */
export { type Draft, endDraft, readDraft, saveDraft } from "./draft.ts";
export {
	DECISION_GUIDANCE,
	DECISIONS_FORM,
	PICKUP_GUIDANCE,
	PLAN_GUIDANCE,
	RECORD_GUIDANCE,
	REPLY_GUIDANCE,
	REVIEW_PROMPT,
	TICKETS_GUIDANCE,
} from "./guidance.ts";
export {
	changesBetween,
	inLines,
	leftOutOf,
	type PlanChanges,
	type Source,
	sourceOf,
} from "./headlines.ts";
export { namesFile } from "./names-file.ts";
export { type PlanDecision, readDecisions } from "./read-decisions.ts";
export { readPlanFile } from "./read-plan-file.ts";
export { isSound, reviewPlan } from "./review-plan.ts";
export {
	type ApprovedPlan,
	readTicket,
	type Ticket,
	ticketFor,
	ticketPage,
} from "./ticket.ts";
