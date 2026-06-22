import { AST } from "../grammar/parse.js";
import { Tag, Text, Mention, parsePieces } from "./pieces.js";

export default function lower(root) {
	// resolve literal %begin%end blocks
	root.forEach(AST.Fact, fact => {
		fact.content ??= "";
		if (fact.block) {
			fact.content = fact.block.slice(
				"%begin".length,
				-"%end".length
			) + fact.content;
			delete fact.block;
		}
		fact.content = fact.content
			.replace(/\\(\s|$)/g, "$1")
			.replace(/^\n*|\n*$/g, "")
			.replace(/ {4}/g, "\t");

		const lines = fact.content.split("\n");
		const indents = lines.map(line => line ? line.match(/^\t*/)[0].length : Infinity);
		const minIndent = Math.min(...indents);
		fact.content = lines
			.map(line => line.slice(minIndent))
			.join("\n")
			.replace(/\t/g, "    ");
	});

	// determine list types
	root.forEach(AST.Number, num => {
		num._value = +num.symbol.slice(0, -2);
		delete num.symbol;
	});
	root.forEach(AST.List, list => {
		const type = list.symbols[0].constructor;
		if (!list.symbols.every(sym => sym instanceof type))
			list.error(`Cannot mix bullets and numbers in a list`);
	});

	// attach list headers
	for (let i = 0; i < root.decls.length - 1; i++) {
		const decl = root.decls[i];
		const next = root.decls[i + 1];
		if (
			decl instanceof AST.Meta &&
			decl.cmd === "%list"
		) {
			if (!(next instanceof AST.List))
				decl.error(`%list must precede a list`);
			next._meta = decl;
		}
	}

	// determine header types
	root.forEach(AST.Header, header => {
		header._level = header.type.length - 1;
		delete header.type;
	});
	root.forEach(AST.BackHeader, header => {
		header._level = header.type.length - 2;
		delete header.type;
	});

	// parse facts
	root.forEach(AST.Fact, fact => {
		try {
			fact._pieces = parsePieces(fact.content);
		} catch (err) {
			fact.error(err.message);
		}

		delete fact.content;
	});

	return root;
}