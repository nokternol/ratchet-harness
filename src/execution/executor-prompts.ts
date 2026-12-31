const WORK = `You do one small piece of work in a codebase. Make the tests pass, or mend the failure you are shown. Work as the best engineers in this language do, in the way this codebase already does things. Change only the files you may write. Change a file that is there with edits: "find" is text copied exactly from the file, with enough around it to be there only once. Write a file whole only when it is new or short.`;

/** For a model that has no tools. */
export const ONE_REPLY_PROMPT = `${WORK}

Reply with JSON only:
{"files":[{"path":"path/of/a/file","edits":[{"find":"the exact text there now","replace":"the text to put there"}]},{"path":"path/of/a/new/file","content":"the whole file"}]}`;

const TOOLS = `${WORK}

Reply with one JSON object at a time. You are then told what came of it.
{"tool":"read","path":"path/of/a/file"}
{"tool":"edit","path":"path/of/a/file","find":"the exact text there now","replace":"the text to put there"}
{"tool":"write","path":"path/of/a/file","content":"the whole file"}
{"tool":"finish"}`;

/** For a model that may read the files it is told of. */
export const LISTED_FILES_PROMPT = TOOLS;

/** For a model that may look round the whole repo. */
export const WHOLE_REPO_PROMPT = `${TOOLS}
{"tool":"list"} names every file in the repo.`;
