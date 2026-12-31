/** Where this pack's tools keep caches and reports, from the project's root. */
const CACHE = "node_modules/.cache/ratchet";
export const TYPE_CACHE_FILE = `${CACHE}/tsc.tsbuildinfo`;
export const TEST_REPORT_FILE = `${CACHE}/tests.json`;
export const MUTANTS_SEEN_FILE = `${CACHE}/stryker-incremental.json`;
/** Where Stryker writes its JSON report. Only a config file could move it. */
export const MUTATION_REPORT_FILE = "reports/mutation/mutation.json";

/** Where Stryker keeps its copies of the project. A name of our own, so that taking it away never touches a run of the owner's. */
export const MUTATION_COPIES_FOLDER = ".ratchet-mutants";
