/** What opens an address or a file with whatever the computer uses for it. */
export const openerOn = (platform: NodeJS.Platform): string => {
	if (platform === "darwin") return "open";
	return platform === "win32" ? "explorer" : "xdg-open";
};
