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
	await write(data, 200, {
		"Content-Type": "text/json"
	});
}

server.route("POST", "/reload", async write => {
	web.reload();
	await writeJSON(write, "null");
});

server.route("GET", "/nouns", async write => {
	await writeJSON(write, JSON.stringify(web.nouns));
});

server.route("GET", "/query", async (write, { url }) => {
	const query = url.searchParams.get("query");
	const results = web.match(query);
	console.log(`Matching '${query}'`);
	await writeJSON(write, JSON.stringify(results));
});

server.open().then(() => {
	console.log(`Listening at ${server.url}...`);
});