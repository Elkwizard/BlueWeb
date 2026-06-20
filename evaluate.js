import { styleText } from "node:util";
import { AST } from "./grammar/parse.js";
import { fuseText, Mention, parsePieces, Tag, Text } from "./pieces.js";

const setEquals = (a, b) => a.symmetricDifference(b).size === 0;
const lexLess = (a, b) => {
	if (a.length !== b.length) return a.length < b.length;

	for (let i = 0; i < a.length; i++)
		if (a[i] < b[i])
			return true;

	return false;
};

class Fact {
	constructor(text, tags, mentions) {
		this.text = text;
		this.tags = new Map();
		const found = new Set();
		for (const tag of tags) {
			if (found.has(tag.id)) continue;
			found.add(tag.id);
			if (!this.tags.has(tag.name))
				this.tags.set(tag.name, []);
			this.tags.get(tag.name).push(tag);
		}
		this.mentions = mentions;
	}
	get textContent() {
		return this.text.map(text => text.content).join(" ");
	}
	get mentioned() {
		return new Set(this.mentions.flatMap(mention => mention.names));
	}
	get tagIds() {
		return new Set([...this.tags.values()].flat().map(tag => tag.id));
	}
	get pieces() {
		return [
			...this.text,
			...[...this.tags.values()].flat(),
			...this.mentions
		];
	}
	equals(other) {
		if (!setEquals(this.mentioned, other.mentioned))
			return false;

		if (this.textContent.trim() !== other.textContent.trim())
			return false;
		
		if (!setEquals(this.tagIds, other.tagIds))
			return false;
		
		return true;
	}
	hasTag(tagName) {
		return this.tags.has(tagName);
	}
	getTagParams(tagName) {
		if (!this.tags.has(tagName))
			return [];
		return this.tags.get(tagName).map(tag => tag.params);
	}
	getTagNames() {
		return [...this.tags.keys()];
	}
	with(extra) {
		if (!extra.length) return this;
		return Fact.fromPieces([...this.pieces, ...extra]);
	}
	toString() {
		return this.pieces.join(" ");
	}
	toJSON() {
		return this.pieces.map(piece => piece.toJSON());
	}
	static fromPieces(pieces) {
		return new Fact(
			pieces.filter(piece => piece instanceof Text),
			pieces.filter(piece => piece instanceof Tag),
			pieces.filter(piece => piece instanceof Mention)
		);
	}
}

class Noun {
	constructor(name, traits) {
		this.name = name;
		this.traits = traits;
	}
	toString() {
		return `${styleText("magenta", "%noun")} ${this.name} ${this.traits.join(" ")}`;
	}
}

class Rule {
	constructor(node, pattern, body) {
		this.node = node;
		this.pattern = pattern;
		this.matcher = new Matcher(this.pattern, node);
		this.body = body;
	}
	applyOne(fact, vars) {
		const finalize = token => {
			if (token[0] === "$") {
				if (!vars.has(token))
					this.node.error(`Cannot find value for placeholder '${token}'`);

				return vars.get(token);
			}

			return token;
		};

		return this.body.map(piece => {
			if (piece instanceof Tag)
				return new Tag(piece.name, piece.params.map(finalize));

			if (piece instanceof Mention)
				return new Mention(piece.names.map(finalize), piece.required);

			return piece;
		});
	}
	*crossProduct(entries) {
		if (!entries.length) {
			yield [];
			return;
		}

		const [[key, values], ...rest] = entries;

		for (const value of values)
			for (const entries of this.crossProduct(rest))
				yield [[key, value], ...entries];
	}
	apply(db) {
		let changed = 0;

		for (const { fact, vars } of this.matcher.match(db)) {
			const varsOptions = [...this.crossProduct([...vars])]
				.map(entries => new Map(entries));

			const newFact = fact.with(
				varsOptions.flatMap(vars => this.applyOne(fact, vars))
			);

			if (!fact.equals(newFact)) {
				// console.log(`TRANSFORMED VIA ${this}:\n${fact}\n${newFact}`);
				changed++;
				db.replace(fact, newFact);
			}
		}
		
		return changed;
	}
	toString() {
		return `${styleText("magenta", "%rule")} ${this.pattern.join(" ")} => ${this.body.join(" ")}`;
	}
}

class Matcher {
	constructor(pattern, node) {
		this.node = node;
		this.text = pattern.filter(piece => piece instanceof Text);
		this.tags = pattern.filter(piece => piece instanceof Tag);
	}
	error(message) {
		if (!this.node) throw new Error(message);
		this.node.error(message);
	}
	matchOne(fact) {
		const vars = new Map();

		for (const tag of this.tags) {
			const targetParams = tag.params;

			let matched = false;
			paramLoop: for (const params of fact.getTagParams(tag.name)) {
				if (params.length < targetParams.length) continue;
	
				for (let i = 0; i < targetParams.length; i++) {
					const target = targetParams[i];
					const param = params[i];
	
					if (target[0] === "$") {
						if (!vars.has(target))
							vars.set(target, new Set());
						vars.get(target).add(param);
					} else if (target === "_") {
						// placeholder
					} else if (target !== param) {
						continue paramLoop;
					}
				}

				matched = true;
			}

			if (!matched) return null;
		}

		return vars;
	}
	match(db) {
		return [...db.query(new Fact(this.text, this.tags, []))]
			.map(fact => ({ fact, vars: this.matchOne(fact) }))
			.filter(result => result.vars);
	}
	toJSON() {
		return [...this.text, ...this.tags].map(piece => piece.toJSON());
	}
	toString() {
		return [...this.text, ...this.tags].join(" ");
	}
}

class Index {
	constructor(itemToKeys) {
		this.items = new Set();
		this.itemToKeys = itemToKeys;
		this.keyToItems = new Map();
	}
	#getItems(key) {
		return this.keyToItems.get(key) ?? new Set();
	}
	add(item) {
		this.items.add(item);
		const keys = this.itemToKeys(item);
		for (const key of keys) {
			if (!this.keyToItems.has(key))
				this.keyToItems.set(key, new Set());
			this.keyToItems.get(key).add(item);
		}
	}
	delete(item) {
		if (!this.items.has(item))
			return false;

		this.items.delete(item);
		const keys = this.itemToKeys(item);
		for (const key of keys)
			this.keyToItems.get(key).delete(item);

		return true;
	}
	replace(item, newItem) {
		this.delete(item);
		this.add(newItem);
	}
	query(item) {
		const keys = this.itemToKeys(item);

		if (!keys.length) return new Set(this.items);
		
		return new Set(keys.reduce(
			(current, key) => {
				const matches = this.#getItems(key);
				return current.filter(item => matches.has(item));
			},
			[...this.#getItems(keys[0])]
		));
	}
}

class FactSet {
	constructor() {
		this.facts = new Set();
		this.byTag = new Index(fact => fact.getTagNames());
		this.byWord = new Index(fact => [fact.textContent, ...fact.mentioned]
			.join(" ")
			.split(/\b/g)
			.filter(piece => /^\w+$/.test(piece))
			.map(piece => piece.toLowerCase())
		);
	}
	*[Symbol.iterator]() {
		yield* this.facts;
	}
	add(fact) {
		this.facts.add(fact);
		this.byTag.add(fact);
		this.byWord.add(fact);
	}
	delete(fact) {
		this.facts.delete(fact);
		this.byTag.delete(fact);
		return this.byWord.delete(fact);
	}
	replace(fact, newFact) {
		this.delete(fact);
		this.add(newFact);
	}
	query(fact) {
		return this.byTag.query(fact).intersection(this.byWord.query(fact));
	}
	static one(fact) {
		const result = new FactSet();
		result.add(fact);
		return result;
	}
	static from(iterable) {
		const result = new FactSet();
		for (const fact of iterable)
			result.add(fact);
		return result;
	}
}

function parseNoun(noun) {
	if (!noun.fact)
		noun.error(`%noun declarations must have a body`);

	const pieces = noun.fact._pieces;

	if (!(pieces[0] instanceof Text))
		noun.error(`Noun name must be plain text`);

	const names = pieces[0].content
		.split(",")
		.map(piece => piece.trim());

	if (pieces.length === 1)
		noun.error(`A noun must have at least one trait`);

	const traits = pieces
		.slice(1)
		.map(piece => {
			if (
				piece instanceof Tag &&
				piece.params.length === 1 &&
				piece.params[0] === ""
			) {
				return new Tag(piece.name, [names[0]]);
			}

			return piece;
		});

	return {
		name: names[0],
		nouns: names.map(name => new Noun(name, traits))
	};
}

function parseRule(rule) {
	if (!rule.fact)
		rule.error(`%rule declarations must have a body`);

	if (rule.fact._pieces.length < 3)
		rule.error(`A %rule must be of the form #pattern => #additions`);

	const pieces = rule.fact._pieces;
	const arrowIndex = pieces.findIndex(piece => piece instanceof Text && piece.content.trim() === "=>");

	if (arrowIndex === -1)
		rule.error(`%rule declarations must use the '=>' operator`);

	const pattern = pieces.slice(0, arrowIndex);
	const additions = pieces.slice(arrowIndex + 1);
	
	if (!pattern.length || !additions.length)
		rule.error(`Both %rule clauses must be non-empty`);

	return new Rule(rule, pattern, additions);
}

function parseFact(fact) {
	return Fact.fromPieces(fuseText(fact._pieces));
}

function applyNouns(fact, textToNouns) {
	return fact.with([
		...fact.text.flatMap(text => textToNouns(text.content)),
		...fact.mentions.flatMap(mention => mention.names.flatMap(name => {
			const nouns = textToNouns(name);
			// if (!nouns.length && mention.required)
			// 	console.error(styleText("red", `You mentioned @(${name}), which doesn't refer to any %noun`));
			return nouns;
		}))
	]);
}

function parseNouns(metas) {
	const nounNames = [];

	const nameToNoun = new Map();
	const matchNames = new Set();
	for (const decl of metas.filter(meta => meta.cmd === "%noun")) {
		const { name, nouns } = parseNoun(decl);
		nounNames.push(name);
		for (const noun of nouns) {
			const key = noun.name.toLowerCase();
			if (nameToNoun.has(key))
				decl.error(`Cannot redeclare noun '${key}'`);
			nameToNoun.set(key, noun);
			matchNames.add(noun.name);
		}
	}

	const regexSource = [...matchNames]
		.sort((a, b) => b.length - a.length)
		.map(name => {
			const nameRegex = name
				.split("")
				.map(letter => {
					return `(?:${RegExp.escape(letter.toUpperCase())}|${RegExp.escape(letter)})`;
				})
				.join("");
			return `(?:\\b${nameRegex}\\b)`;
		})
		.join("|");
	
	const regex = new RegExp(regexSource, "g");
	
	const textToNouns = text => {
		if (!nameToNoun.size) return [];
		const matched = [...text.matchAll(regex)]
			.map(match => nameToNoun.get(match[0].toLowerCase()));
		return matched.flatMap(noun => noun.traits);
	};

	return {
		nouns: nounNames,
		textToNouns
	};
}

export default function evaluate(root) {
	const metas = root.decls.filter(decl => decl instanceof AST.Meta);

	const { nouns, textToNouns } = parseNouns(metas);

	const rules = metas
		.filter(decl => decl.cmd === "%rule")
		.map(parseRule);
	let db = FactSet.from(
		root.decls
			.filter(decl => decl instanceof AST.Fact)
			.map(parseFact)
	);

	let changed;
	let steps = 0;
	do {
		if (steps++ > 500)
			throw new Error(`Iteration limit exceeded, please check your %rules`);

		changed = 0;
		
		db = FactSet.from([...db].map(fact => applyNouns(fact, textToNouns)));

		for (const rule of rules)
			changed += rule.apply(db);
	} while (changed > 0);
	
	const createMatcher = text => {
		const fact = applyNouns(Fact.fromPieces(parsePieces(text)), textToNouns);
		return new Matcher(fact.pieces);
	};

	return { db, createMatcher, nouns };
}