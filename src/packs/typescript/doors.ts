/** Files that decide what the gates check, or what is installed. Changing one is never a slice's own choice. */
export const TYPESCRIPT_ONE_WAY_DOORS: string[] = [
	"**/package.json",
	"package-lock.json",
	".npmrc",
	"**/tsconfig*.json",
	"**/biome.json",
	"**/biome.jsonc",
	"**/.dependency-cruiser.*",
	"**/vitest.config.*",
	"**/stryker.config.*",
	".github/**",
];
