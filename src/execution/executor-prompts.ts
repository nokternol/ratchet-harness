const WORK = `You do one small piece of work in a codebase. Make the tests pass, or mend the failure you are shown. Work as the best engineers in this language do, in the way this codebase already does things. Change only the files you may write. Write each file whole.`;

/** For a model that has no tools. */
export const ONE_REPLY_PROMPT = `${WORK}

Reply with JSON only:
{"files":[{"path":"path/of/a/file","content":"the whole file"}]}`;

const TOOLS = `${WORK}

Reply with one JSON object at a time. You are then told what came of it.
{"tool":"read","path":"path/of/a/file"}
{"tool":"write","path":"path/of/a/file","content":"the whole file"}
{"tool":"finish"}`;

/** For a model that may read the files it is told of. */
export const LISTED_FILES_PROMPT = TOOLS;

/** For a model that may look round the whole repo. */
export const WHOLE_REPO_PROMPT = `${TOOLS}
{"tool":"list"} names every file in the repo.`;
