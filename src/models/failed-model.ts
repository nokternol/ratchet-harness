/** Why a model gave no answer, by its name in the user's list. */
export const failedModel = (name: string, cause: unknown): Error => {
	const reason = cause instanceof Error ? cause.message : String(cause);
	return new Error(`${name}: ${reason}`, { cause });
};
