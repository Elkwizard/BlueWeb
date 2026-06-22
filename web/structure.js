import { AST } from "../grammar/parse.js";
import { fuseText, Mention, Tag, Text } from "./pieces.js";

const generateID = () => Math.random().toString(36).slice(2);

function lowerLists(root) {
	root.transform(AST.Meta, meta => {
		if (meta.cmd !== "%list") return meta;
	});
	root.transform(AST.List, list => {
		const ordered = list.symbols[0] instanceof AST.Number;
		let index = ordered ? "index" : null;
		let id = null;
		let global = [];
		if (list._meta) {
			const pieces = list._meta.fact?._pieces ?? [];
			if (pieces[0] instanceof Text && pieces[0].content === "(") {
				const tag = pieces[1];
				if (!(tag instanceof Tag))
					list._meta.error(`List order names must be #tags`);

				if (tag.params.length)
					list._meta.error(`List order #tags cannot have parameters`);

				index = tag.name;
				pieces.splice(0, 3);
			}
			[{ content: id }, ...global] = fuseText(pieces);
			id = id.trim();
		}

		global.push(new Tag("web-list", [
			id || generateID(),
			...(ordered ? [index] : [])
		]));
		if (id) global.push(new Mention([id], false));

		if (index !== null && !ordered)
			list.error(`Cannot provide an index tag for an unordered list`);

		return list.symbols.map((symbol, i) => {
			let fact = list.facts[i];
			if (!(fact instanceof AST.Fact))
				fact = null;

			let result = AST.make.Fact().from(fact ?? symbol);
			result._pieces = [...(fact?._pieces ?? []), ...global];
			if (ordered) result._pieces.push(new Tag(
				index,
				[String(symbol._value)]
			));
			return result;
		});
	});
}

function lowerHeaders(root) {
	const headers = [];

	root.forEach(AST.Header, header => {
		if (!header.fact) return;
		
		const [{ content: text }, ...rest] = fuseText(header.fact._pieces);
		header.fact._pieces = rest;
		if (text) header.fact._pieces.push(new Mention([text]));
	});

	for (const decl of root.decls) {
		if (decl instanceof AST.Header) {
			while (headers.length < decl._level)
				headers.push([]);
			headers.length = decl._level + 1;
			headers[decl._level] = decl.fact?._pieces ?? [];
		}

		if (decl instanceof AST.Fact) {
			decl._pieces.push(...headers.flat());
		}

		if (decl instanceof AST.BackHeader) {
			const targetLength = decl._level;
			if (targetLength >= headers.length)
				decl.error(`Cannot close a ${"%".repeat(decl._level + 1)} header as none are open`);
			headers.length = targetLength;
		}
	}

	root.transform([AST.Header, AST.BackHeader], node => undefined);
}

function addIds(root) {
	for (const decl of root.decls) {
		if (decl instanceof AST.Fact)
			decl._pieces.push(new Tag("web-id", [generateID()]));
	}
}

export default function structure(root) {
	lowerLists(root);
	lowerHeaders(root);
	addIds(root);
}