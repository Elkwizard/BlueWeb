import { styleText } from "node:util";
import { AST, parse } from "./grammar/parseFact.js";

export class Tag {
	constructor(name, params = []) {
		this.name = name;
		this.params = params;
	}
	get id() {
		if (!this.params.length) return this.name;
		return `${this.name}(${this.params.join(", ")})`;
	}
	toJSON() {
		return {
			type: "tag",
			string: `#${this.id}`,
			...this
		};
	}
	toString() {
		return styleText("green", `#${this.id}`);
	}
}

export class Mention {
	constructor(names, required = true) {
		this.names = names;
		this.required = required;
	}
	toJSON() {
		return {
			type: "mention",
			string: `@(${this.names.join(", ")})`,
			...this
		};
	}
	toString() {
		return styleText("yellow", `@(${this.names.join(", ")})`);
	}
}

export class Text {
	constructor(content) {
		this.content = content;
	}
	toJSON() {
		return {
			type: "text",
			...this
		};
	}
	toString() {
		return this.content;
	}
}

export function fuseText(pieces) {
	const textContent = pieces
		.filter(piece => piece instanceof Text)
		.map(piece => piece.content)
		.join(" ")
		.replace(/(^|\n)\s*(\n|$)/g, "$1$2")
		.replace(/^\n*|\n*$/g, "")
		.trimEnd();
	
	const meta = pieces.filter(piece => !(piece instanceof Text));
	return [new Text(textContent), ...meta];
}

export function parsePieces(text) {
	const { pieces = [] } = parse(text).removeMetadata();
	return pieces
		.map(piece => {
			const text = piece.text.trim();
			if (piece instanceof AST.Tag) {
				const [, name,, paramText] = text.match(/#([\w-]+)\s*(\((.*?)\))?/);
				const params = (paramText ?? "")
					.split(",")
					.map(param => param.trim());
				
				return new Tag(
					name,
					// account for #tag() separate from #tag
					paramText === undefined ? [] : params
				);
			}
			
			if (piece instanceof AST.Mention) {
				const [, nameText] = text.match(/@\s*\((.*?)\)/);
				const names = nameText
					.split(",")
					.map(name => name.trim());
				return new Mention(names);
			}

			return new Text(piece.text);
		});
}