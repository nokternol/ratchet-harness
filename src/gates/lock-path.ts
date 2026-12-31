/**
 * Where the holder of a lock listens, and others connect to wait for it. The first character makes it a name that Linux keeps in
 * memory, not a file, so it is given up when its holder dies.
 */
export const lockPath = (name: string): string => `\0ratchet-${name}`;
