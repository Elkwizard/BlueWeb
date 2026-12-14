export const generateID = () => Math.random().toString(36).slice(2);

export function* crossProduct(entries) {
	if (!entries.length) {
		yield [];
		return;
	}

	const [[key, values], ...rest] = entries;

	for (const value of values)
		for (const entries of crossProduct(rest))
			yield [[key, value], ...entries];
}