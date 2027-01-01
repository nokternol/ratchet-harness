import { z } from "zod";
import { textIn } from "../disk/index.ts";
import { type ModelEntry, ModelListSchema } from "./model-types.ts";

const nameUsedTwice = (models: readonly ModelEntry[]): string | undefined =>
	models
		.map(({ name }) => name)
		.find((name, index, names) => names.indexOf(name) !== index);

/** The user's own list. Gives undefined when they have none. */
export const readModelList = (path: string): ModelEntry[] | undefined => {
	const text = textIn(path);
	if (text === undefined) return undefined;
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch (cause) {
		throw new Error(`${path} could not be read as JSON`, { cause });
	}
	const list = ModelListSchema.safeParse(data);
	if (!list.success)
		throw new Error(`${path} is wrong:\n${z.prettifyError(list.error)}`);
	const name = nameUsedTwice(list.data);
	if (name) throw new Error(`${path} gives two models the name ${name}`);
	return list.data;
};
