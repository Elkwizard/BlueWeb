import structure from "./structure.js";
import evaluate from "./evaluate.js";
import { AST, parse } from "../grammar/parse.js";
import lower from "./lower.js";
import { getAllFiles } from "../directoryTree.js";

export default class BlueWeb {
	constructor(getSources) {
		this.getSources = getSources;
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
		const root = lower(AST.make.root(
			this.getSources().flatMap(({ name, content }) => {
				content = content.replaceAll("\r", "");
				const { decls = [] } = parse(content, { filename: name });

				decls.push(AST.make.Header("%"), AST.make.BackHeader("-%"));
				return decls;
			})
		));

		structure(root);
		this.context = evaluate(root);
	}
}