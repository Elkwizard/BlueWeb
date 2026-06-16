import fs from "node:fs";
import path from "node:path";
import structure from "./structure.js";
import evaluate from "./evaluate.js";
import { AST, parse } from "./grammar/parse.js";
import lower from "./lower.js";

export default class BlueWeb {
	constructor(sources) {
		this.sources = sources;
		this.reload();
	}
	get nouns() {
		return this.context.nouns;
	}
	/**
	 * 
	 * @typedef {(
	 *	{ type: "text", content: string } |
	 *	{ type: "tag", name: string, string: string, params: string[] } |
	 *	{ type: "mention", names: string[], string: string }
	 * )} Piece
	 * @param {string} query 
	 * @returns {{
	 *  error?: string
	 * 	matcher?: Piece[],
	 * 	matches?: { fact: Piece[], vars: [string, string][] }[]
	 * }}
	 */
	match(query) {
		let matcher, matches, error;
		try {
			matcher = this.context.createMatcher(query);
			matches = matcher.match(this.context.db);
		} catch (err) {
			error = err;
		}

		return {
			matcher: matcher?.toJSON(),
			error: error?.stack,
			matches: matches?.map(({ fact, vars }) => ({
				fact: fact.toJSON(),
				vars: [...vars].map(([k, v]) => [k, [...v]])
			}))
		};
	}
	reload() {
		const files = this.sources
			.flatMap(source => this.getFiles(source))
			.filter(file => path.extname(file) === ".blue");
		
		const root = lower(AST.make.root(
			files.flatMap(file => {
				const content = fs.readFileSync(file, "utf-8")
					.replaceAll("\r", "");
				const { decls = [] } = parse(content, { filename: file });

				decls.push(AST.make.Header("%"), AST.make.BackHeader("-%"));
				return decls;
			})
		));

		structure(root);
		this.context = evaluate(root);
	}
	getFiles(source) {
		if (fs.statSync(source).isDirectory())
			return fs.readdirSync(source)
				.flatMap(subfile => this.getFiles(path.join(source, subfile)));

		return source;
	}
}