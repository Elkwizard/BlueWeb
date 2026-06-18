import fs from "node:fs";
import path from "node:path";

function getFiles(source, recurse) {
	if (fs.statSync(source).isDirectory())
		return fs.readdirSync(source)
			.flatMap(subfile => {
				subfile = path.join(source, subfile);
				return recurse ? getFiles(subfile) : subfile;
			});

	return source;
}

export function getAllFiles(sources, recurse = true) {
	return sources.flatMap(source => getFiles(source, recurse));
}