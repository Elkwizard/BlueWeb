import path from "node:path";

export default function createBlueWeb(json) {
	return Object.entries(json)
		.flatMap(([image, { tags = [], facts = [] }]) => {
			const name = path.basename(image);
			return [
				"",
				...facts
			].map(fact => [fact, `#image(${name})`, ...tags].join(" "));
		})
		.join("\n");
}