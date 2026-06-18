import path from "node:path";

export default function createBlueWeb(json) {
	return Object.entries(json)
		.flatMap(([image, { tags }]) => {
			const name = path.basename(image);
			return [`#image(${name})`, ...tags].join(" ");
		})
		.join("\n");
}