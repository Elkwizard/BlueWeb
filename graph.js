const makeLabel = string => {
	return JSON.stringify(string)
		.replace(/\\n|(?="$)/g, "\\l");
};

export function createGraph(facts) {	
	const getTags = fact => {
		return new Set(
			fact
				.filter(piece => piece.type === "tag")
				.map(piece => piece.string)
		);
	};

	const makeFactLabel = fact => {
		return makeLabel(
			fact
				.filter(piece => piece.type === "text")
				.map(piece => piece.content)
				.join(" ")
				.split("\n")
				.flatMap(line => {
					return line
						.split(/(.{0,30}\S*)/g)
						.filter(Boolean)
						.map(line => line.trim());
				})
				.join("\n")
		);
	};

	const tagToFacts = new Map();

	for (const fact of facts) {
		for (const piece of fact) {
			if (piece.type === "tag") {
				if (!tagToFacts.has(piece.string))
					tagToFacts.set(piece.string, new Set());
				tagToFacts.get(piece.string).add(fact);
			}
		}
	}

	const edges = new Set();

	for (const [tag, [...facts]] of tagToFacts) {
		for (let i = 0; i < facts.length; i++) {
			for (let j = i + 1; j < facts.length; j++) {
				const factA = facts[i];
				const factB = facts[j];
				const tagsA = getTags(factA);
				const tagsB = getTags(factB);
				const diff = tagsA.symmetricDifference(tagsB);
				const invisible = diff.size < (tagsA.size + tagsB.size) / 2;
				const a = makeFactLabel(factA);
				const b = makeFactLabel(factB);
				let edge = a < b ? `${a} -- ${b}` : `${b} -- ${a}`;
				if (edge.endsWith('-- "\\l"'))
					continue;
				edge += invisible ? `[style=invis]` : "";
				// edge += `[label=${JSON.stringify([...diff].sort().join(" "))}]`;
				if (!edges.has(edge))
					edges.add(edge);
			}
		}
	}

	return `graph {
		node [shape=point fontname=monospace style=invis]
		${[...edges].join("\n")}
	}`;
}