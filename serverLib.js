import path from "node:path";
import url from "node:url";

process.loadEnvFile(path.join(
	path.dirname(url.fileURLToPath(import.meta.url)),
	".env"
));

const importPath = url.pathToFileURL(path.join(
	process.env.SERVER_LIB_ROOT,
	"server.mjs"
));

export const { Server, MIMES, sendFile } = await import(importPath);