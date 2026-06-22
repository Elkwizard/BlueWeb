export default function color(code, text) {
	return `\x1b[${code}m${text}\x1b[0m`;
}