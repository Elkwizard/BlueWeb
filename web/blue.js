import structure from "./structure.js";
import evaluate from "./evaluate.js";
import { AST, parse } from "../grammar/parse.js";
import lower from "./lower.js";
import { query } from "../query/query.js";

/**
 * @typedef {(
 *	{ type: "text", content: string } |
 *	{ type: "tag", name: string, string: string, params: string[] } |
 *	{ type: "mention", names: string[], string: string }
 * )} Piece
 */

/**
 * @typedef {{
 *  error?: string
 * 	matcher?: Piece[],
 * 	matches?: { fact: Piece[], vars: [string, string][] }[]
 * }} QueryResult
 */

export default class BlueWeb {
	constructor(getSources) {
		this.getSources = getSources;
	}
	async getNouns() {
		return this.context.nouns;
	}
	/**
	 * @param {string} text 
	 * @returns {QueryResult}
	 */
	async query(text) {
		return query(this, text);
	}
	/**
	 * @param {string} query 
	 * @returns {QueryResult}
	 */
	async match(query) {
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
	async reload() {
		try {
			const root = lower(AST.make.root(
				(await this.getSources()).flatMap(({ name, content }) => {
					content = content.replaceAll("\r", "");
					const { decls = [] } = parse(content, { filename: name });
	
					decls.push(AST.make.Header("%"), AST.make.BackHeader("-%"));
					return decls;
				})
			));
	
			structure(root);
			
			console.time("evaluate");
			this.context = evaluate(root);
			console.timeEnd("evaluate");
		} catch (err) {
			if (!this.context) throw err;
			console.error(err);
		}
	}
}