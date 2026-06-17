import { styleText } from "node:util";
import BlueWeb from "./blue.js";
import fs from "node:fs";
import { createGraph } from "./graph.js";
import child_process from "node:child_process";

const [,, ...files] = process.argv;

const web = new BlueWeb(files);

const SHORT_TAGS = {
	r: "#room($room)",
	e: "#estate($estate)",
	z: "#zone($zone)",
	d: "#date($date)",
	c: "#color($color)",
	s: "#shape($shape)",
	ch: "#chess($side, $piece)",
	p: "#person($person)",
	i: "#web-id($id)"
};

// fs.writeFileSync("concepts.dot", createGraph(web.match("").matches.map(match => match.fact)), "utf-8");
// child_process.exec("fdp concepts.dot -Tsvg > concepts.svg");

const shortTagRegex = new RegExp(`#(${
	Object.keys(SHORT_TAGS)
		.map(key => RegExp.escape(key))
		.join("|")
})\\b`, "g");

const formatPieces = pieces => pieces
	.map(piece => {
		if (piece.type === "tag")
			return styleText("green", piece.string);
		if (piece.type === "mention")
			return styleText("yellow", piece.string);
		return piece.content;
	})
	.join(" ");

const formatMatcher = matcher => formatPieces(matcher);

const formatFact = (pieces, short) => {
	pieces = pieces.filter(piece => !(piece.type === "tag" && piece.name.startsWith("web-")));
	if (short) pieces = pieces.filter(piece => piece.type === "text");
	return formatPieces(pieces);
};

const formatVar = (k, [...v]) => {
	const value = v.length === 1 ? v[0] : `[${v.join(", ")}]`;
	return styleText("red", `${k} = ${value}`);
};

process.stdin.on("data", buffer => {
	let text = buffer
		.toString()
		.trim()
		.replace(shortTagRegex, (_, name) => {
			return SHORT_TAGS[name] ?? `#${name}`;
		});

	if (text === "RELOAD") {
		console.log(styleText("green", "Reloading..."));
		try {
			web.reload();
			console.log(styleText("green", "Reloaded.\n"));
		} catch (err) {
			console.log(styleText("red", `Failed to reload: ${err.stack}\n`));
		}
		return;
	}

	const short = text.match(/^-*/)[0].length;
	if (short) text = text.slice(short).trim();
	const { matcher, error, matches } = web.match(text);
	
	console.log(styleText("blue", `=== MATCHING ${matcher ? formatMatcher(matcher) : "<INVALID>"} ===`));

	if (error) {
		console.log(styleText("red", error + "\n"));
		return;
	}

	if (!matches.length) {
		console.log(styleText("red", "There were no matches.\n"));
		return;
	}

	const summaryVars = new Map();
	for (const { vars } of matches) {
		for (const [key, values] of vars) {
			if (!summaryVars.has(key)) summaryVars.set(key, new Set());
			const summary = summaryVars.get(key);
			for (const value of values)
				summary.add(value);
		}
	}
	
	if (short === 3) {
		console.log([...summaryVars].map(([k, v]) => styleText("red", `|${k}| = ${v.size}`)).join("\n"));
	} else if (short === 2) {
		console.log([...summaryVars].map(([k, v]) => formatVar(k, v)).join("\n"));
	} else {
		for (const { fact, vars } of matches) {
			const varText = [...vars]
				.map(([k, v]) => formatVar(k, v))
				.join(", ");
			const factText = short === 1 ? formatFact(fact, true) : formatFact(fact, false);
			const log = `${factText} ${varText}`;
			if (log.trim()) console.log(log);
		}
	}

	console.log("");
});