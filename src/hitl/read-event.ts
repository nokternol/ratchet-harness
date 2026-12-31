import { type UiEvent, UiEventSchema } from "./protocol.ts";

export const readEvent = (text: string): UiEvent | undefined => {
	try {
		return UiEventSchema.parse(JSON.parse(text));
	} catch {
		return undefined;
	}
};
