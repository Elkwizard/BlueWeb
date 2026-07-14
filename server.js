import { fileURLToPath } from "node:url";
import path from "node:path";
import web from "./core.js";
import { Server, sendFile } from "/G:/My Drive/Desktop/ServerLib/server.mjs";

const server = new Server({
	protocol: "http",
	hostname: "localhost",
	port: 8101
});

async function writeJSON(write, data) {
	await write(JSON.stringify(data), 200, {
		"Content-Type": "text/json"
	});
}

server.route("POST", "/reload", async write => {
	await web.reload();
	await writeJSON(write, null);
});

server.route("GET", "/nouns", async write => {
	await writeJSON(write, await web.getNouns());
});

server.route("GET", "/query", async (write, { url }) => {
	const query = url.searchParams.get("query");
	const results = await web.match(query);
	console.log(`Matching '${query}'`);
	await writeJSON(write, results);
});

server.open().then(() => {
	console.log(`Listening at ${server.url}...`);
});