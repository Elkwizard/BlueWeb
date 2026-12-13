import web from "./core.js";
import { Server } from "./serverLib.js";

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

function createMatchRoute(type) {
	server.route("GET", `/${type}`, async (write, { url }) => {
		const query = url.searchParams.get("query");
		const results = await web[type](query);
		console.log(`Matching '${query}' via ${type.toUpperCase()}`);
		await writeJSON(write, results);
	});
}

createMatchRoute("match");
createMatchRoute("query");

server.open().then(() => {
	console.log(`Listening at ${server.url}...`);
});