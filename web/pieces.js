import color from "./color.js";
import { AST, parse } from "../grammar/parseFact.js";

export class Tag {
	constructor(name, params = []) {
		this.name = name;
		this.params = params;

		if (this.params.length) {
			this.id = `${this.name}(${this.params.join(", ")})`;
		} else {
			this.id = this.name;
		}
	}
	toJSON() {
		return {
			type: "tag",
			string: `#${this.id}`,
			name: this.name,
			params: this.params
		};
	}
	toString() {
		return color(32, `#${this.id}`);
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
			names: this.names
		};
	}
	toString() {
		return color(33, `@(${this.names.join(", ")})`);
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