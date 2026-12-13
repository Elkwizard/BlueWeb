class Operator {
	async eval(web) {

	}
	toJSON() {
		return {
			type: this.constructor.name.toLowerCase(),
			...this
		};
	}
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

class BinaryOperator extends Operator {
	constructor(a, b) {
		super();
		this.a = a;
		this.b = b;
	}
	async eval(web) {
		return this.merge(
			...await Promise.all([
				this.a.eval(web),
				this.b.eval(web)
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
	merge(a, b) {
		return setMerge(a, b, "difference");
	}
}

class Union extends BinaryOperator {
	merge(a, b) {
		return setMerge(a, b, "union");
	}
}

class Literal extends Operator {
	constructor(value) {
		super();
		this.value = value;
	}
	async eval(web) {
		const match = await web.match(this.value);
		if (match.error) {
			const err = new Error();
			err.stack = match.error;
			throw err;
		}
		return match.matches;
	}
}

function parse(query) {
	const tokens = query
		.split(/([\w\s]+|[()]|(?:\#[\w-]+|@)(?:\(.*?\))?)?/g)
		.map(tok => tok.trim())
		.filter(Boolean)
		.map(tok => {
			if (tok === "(")
				return { type: "open" };
			if (tok === ")")
				return { type: "close" };
			if (tok === "-")
				return { type: "difference" };
			if (tok === "+")
				return { type: "union" };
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

	function createOperatorParser(Node, type, op, parseOperand) {
		return () => {
			let term = parseOperand();
			if (!term) return null;
			while (true) {
				if (!peek(type)) return term;
				take(type);
				const next = parseOperand();
				if (!next) throw new Error(`Missing right-hand operand to '${op}'`);
				term = new Node(term, next);
			}
		};
	}

	function parseTerm() {
		if (peek("open")) {
			take("open");
			const value = parseExpression();
			take("close");
			return value;
		}

		if (peek("literal"))
			return new Literal(take("literal"));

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

	const parseDifference = createOperatorParser(Difference, "difference", "-", parseIntersection);
	const parseUnion = createOperatorParser(Union, "union", "+", parseDifference);

	const parseExpression = parseUnion;

	return parseExpression();
}

export async function query(web, text) {
	try {
		const parsed = parse(text);
		return {
			matcher: parsed,
			matches: await parsed.eval(web)
		};
	} catch (err) {
		console.error(err);
		return { error: err.stack };
	}
}
