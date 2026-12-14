import { crossProduct, generateID } from "../web/util.js";

class Expression {
	async eval(web, scope) {

	}
	toJSON() {
		return {
			type: this.constructor.name.toLowerCase(),
			...this
		};
	}
}

function lookup(scope, name) {
	return scope.get(name);
}
function update(scope, name, value) {
	scope = new Map(scope);
	scope.set(name, value);
	return scope;
}
function substitute(string, scope) {
	return string
		.replace(/\$\w*/g, name => lookup(scope, name) ?? name);
}
function createMatch(fact, vars, id = generateID()) {
	return {
		fact: [
			...fact.filter(piece => piece.name !== "web-id"),
			{ type: "tag", name: "web-id", params: [id] }
		],
		vars
	};
}

function matchToString(match) {
	return match.fact
		.filter(piece => piece.type === "text")
		.map(piece => piece.content)
		.join(" ");
}

function createResultMap(results) {
	const idToResult = new Map();
	for (const result of results) {
		const { params: [id] } = result.fact.find(
			piece => piece.type === "tag" && piece.name === "web-id"
		);
		idToResult.set(id, result);
	}
	return idToResult;
}
function setMerge(a, b, op) {
	a = createResultMap(a);
	b = createResultMap(b);
	const keys = new Set(a.keys())[op](new Set(b.keys()));
	return [...keys].map(key => {
		const matchA = a.get(key);
		const matchB = b.get(key);
		return {
			fact: matchA?.fact ?? matchB?.fact,
			vars: [...matchA?.vars ?? [], ...matchB?.vars ?? []]
		};
	});
}
function deduplicate(results) {
	return setMerge(results, [], "union");
}

class BinaryOperator extends Expression {
	constructor(a, b) {
		super();
		this.a = a;
		this.b = b;
	}
	transform(fn) {
		return fn(new BinaryOperator(
			this.a.transform(fn),
			this.b.transform(fn)
		));
	}
	async eval(web, scope) {
		return this.merge(
			...await Promise.all([
				this.a.eval(web, scope),
				this.b.eval(web, scope)
			])
		);
	}
}

class Intersection extends BinaryOperator {
	merge(a, b) {
		return setMerge(a, b, "intersection");
	}
}

class Difference extends BinaryOperator {
	static sym = "-";
	merge(a, b) {
		return setMerge(a, b, "difference");
	}
}

class Union extends BinaryOperator {
	static sym = "+";
	merge(a, b) {
		return setMerge(a, b, "union");
	}
}

class Sequence extends BinaryOperator {
	async eval(web, scope) {
		const src = await this.a.eval(web, scope);
		const groupedSubmatchPromises = src
			.map(match => {
				const submatchPromises = [...crossProduct(match.vars)]
					.map(async entries => {
						const pipeScope = entries.reduce(
							(env, [name, value]) => update(env, name, value),
							scope
						);
						const submatches = await this.b.eval(web, pipeScope);
						return submatches
							.flatMap(submatch => this.sequence(match, submatch))
					});

				return Promise.all(submatchPromises);
			});

		const groupedSubmatches = await Promise.all(groupedSubmatchPromises);
		return deduplicate(groupedSubmatches.flat(2));
	}
}

class Pipe extends Sequence {
	static sym = "|";
	static right = true;
	sequence(a, b) {
		return b;
	}
}

class Unique extends Sequence {
	static sym = "@";
	static right = true;
	sequence(a, b) {
		return createMatch(a.fact, a.vars, matchToString(b));
	}
}

class Value extends Expression {
	constructor(content) {
		super();
		this.content = content;
	}
	async eval(web, scope) {
		const content = substitute(this.content, scope);
		return [createMatch(
			[{ type: "text", content }], []
		)];
	}
}

class Variable extends Expression {
	constructor(name, value) {
		super();
		this.name = name;
		this.value = value;
	}
	async eval(web, scope) {
		const values = (await this.value.eval(web, scope))
			.map(matchToString);
		
		return [createMatch(
			[], [[this.name, values]]
		)];
	}
}

class Literal extends Expression {
	constructor(content) {
		super();
		this.content = content;
	}
	transform(fn) {
		return fn(this);
	}
	async eval(web, scope) {
		const match = await web.match(substitute(this.content, scope));
		if (match.error) {
			const err = new Error();
			err.stack = match.error;
			throw err;
		}
		return match.matches;
	}
}

function parse(query) {
	const operators = [Difference, Union, Unique, Pipe];

	const tokens = query
		.split(/([$\w\s]+|[=@()|+!-]|(?:\#[\w-]+|@)(?:\(.*?\))?)?/g)
		.map(tok => tok.trim())
		.filter(Boolean)
		.map(tok => {
			if (tok === "(")
				return { type: "open" };
			if (tok === ")")
				return { type: "close" };
			if (tok === "=")
				return { type: "value" };
			if (tok === "!")
				return { type: "variable" };
			
			const op = operators.find(op => op.sym === tok);
			if (op)
				return { type: op.name };
			
			return { type: "literal", content: tok };
		});

	function peek(type) {
		if (!tokens.length) return false;
		return tokens[0].type === type;
	}

	function take(type) {
		const tok = tokens.shift();
		if (type && tok.type !== type)
			throw new Error(`Unexpected token type '${tok.type}', expected '${type}'`); 
		return tok.content;
	}

	function createOperatorParser(Node, parseOperand) {
		return () => {
			const terms = [parseOperand()];
			if (!terms[0]) return null;
			while (true) {
				if (!peek(Node.name))
					return terms[Node.right ? "reduceRight" : "reduce"](
						(a, b) => Node.right ? new Node(b, a) : new Node(a, b)
					);
				
				take();
				const next = parseOperand();
				if (!next) throw new Error(`Missing right-hand operand to '${Node.sym}'`);
				terms.push(next);
			}
		};
	}

	function parseTerm() {
		if (peek("open")) {
			take();
			const value = parseExpression();
			take("close");
			return value;
		}

		if (peek("literal"))
			return new Literal(take());

		if (peek("value")) {
			take();
			return new Value(take("literal"));
		}

		if (peek("variable")) {
			take();
			const name = take("literal");
			if (!name.startsWith("$"))
				throw new Error(`Variable name must start with a '$', got '${name}'`);
			return new Variable(name, parseTerm());
		}

		return null;
	}
	
	function parseIntersection() {
		let term = parseTerm();
		if (!term) return null;
		while (true) {
			const next = parseTerm();
			if (!next) break;
			term = new Intersection(term, next);
		}
		return term;
	}

	const parseExpression = operators.reduce(
		(parse, operator) => createOperatorParser(operator, parse),
		parseIntersection
	);

	return parseExpression();
}

export async function query(web, text) {
	try {
		const parsed = parse(text);
		console.dir(parsed, { depth: null });
		return {
			matcher: parsed,
			matches: await parsed.eval(web, new Map())
		};
	} catch (err) {
		console.error(err);
		return { error: err.stack };
	}
}
