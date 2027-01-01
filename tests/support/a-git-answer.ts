import { vi } from "vitest";
import * as git from "../../src/git/index.ts";

/** What git would say of a project that holds these files. The caller's file must mock the git module. */
export const gitKnows = (
	files: Readonly<Record<string, string>>,
	gone: readonly string[] = [],
): void => {
	vi.mocked(git.repoFiles).mockResolvedValue([...Object.keys(files), ...gone]);
	vi.mocked(git.deletedFiles).mockResolvedValue(gone);
	vi.mocked(git.contentHashes).mockImplementation(
		async (_run, _root, paths) =>
			new Map(paths.map((path) => [path, `hash of ${files[path]}`])),
	);
};
