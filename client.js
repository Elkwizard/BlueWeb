class BlueWeb {
	#url;
	constructor(url) {
		this.#url = url;
	}
	async #fetchJSON(method, endpoint, body = null) {
		const response = await fetch(this.#url + endpoint, {
			method,
			body
		});
		if (!response.ok)
			throw new Error(`${response.status}: ${await response.text()}`);

		return response.json();
	}
	async getNouns() {
		return this.#fetchJSON("GET", "/nouns");
	}
	async query(query) {
		return this.#fetchJSON("GET", `/query?${new URLSearchParams({ query })}`);
	}
	async match(query) {
		return this.#fetchJSON("GET", `/match?${new URLSearchParams({ query })}`);
	}
	async reload() {
		await this.#fetchJSON("POST", "/reload");
	}
}