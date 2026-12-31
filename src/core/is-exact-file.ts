export const isExactFile = (path: string): boolean => !/[*?{]|\/$/.test(path);
