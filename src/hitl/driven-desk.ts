import type { RunTool } from "../gates/index.ts";
import { drive } from "./drive.ts";
import { listenToDriver, refuseSecondWindow } from "./driver-line.ts";
import type { DeskRequest, OpenDesk } from "./hitl-types.ts";
import { openDesk } from "./open-desk.ts";

export type DrivenDeskRequest = DeskRequest & {
	readonly runTool: RunTool;
	/** Where other programs of this user reach the window. */
	readonly socketPath: string;
};

/** Opens a window that other programs can drive until it goes. */
export const drivenDesk = async ({
	runTool,
	socketPath,
	...request
}: DrivenDeskRequest): Promise<OpenDesk> => {
	await refuseSecondWindow(socketPath);
	const desk = await openDesk(request);
	try {
		const line = await listenToDriver(
			socketPath,
			drive({ repoRoot: request.repoRoot, runTool, desk }),
		);
		void desk.gone.then(line.close);
	} catch (error) {
		await desk.shut();
		throw error;
	}
	return desk;
};
