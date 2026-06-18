import fs from "node:fs";
import path from "node:path";

function getFiles(source) {
	if (fs.statSync(source).isDirectory())
		return fs.readdirSync(source)
			.flatMap(subfile => getFiles(path.join(source, subfile)));

	return source;
}

export function getAllFiles(sources) {
	return sources.flatMap(getFiles);
}