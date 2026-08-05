import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import http from "node:http";
import { getAllFiles } from "../directoryTree.js";
import { fileURLToPath } from "node:url";
import { Server, MIMES, sendFile } from "/G:/My Drive/Desktop/ServerLib/server.mjs";
import createBlueWeb from "./blueify.js";

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

const uuid = crypto.randomUUID();

const { values: {
	output, json, port, imageRoot
} } = parseArgs({
	options: {
		output: {
			type: "string",
			short: "o",
			default: `images-${uuid}.blue`
		},
		json: {
			type: "string",
			short: "j",
			default: `images-${uuid}.json`
		},
		port: {
			type: "string",
			short: "p",
			default: "8100"
		},
		imageRoot: {
			type: "string",
			short: "i"
		}
	},
	allowPositionals: false
});

const server = new Server({
	protocol: "http",
	hostname: "localhost",
	port: +port
});

server.route("GET", "/images", async write => {
	const imageFiles = fs.readdirSync(imageRoot)
		.filter(file => IMAGE_EXTS.has(path.extname(file).toLowerCase()));
	await write(JSON.stringify(imageFiles));
});

server.route("GET", "/json", async write => {
	if (fs.existsSync(json)) {
		await write(fs.readFileSync(json, "utf-8"));
	} else {
		await write("null");
	}
});

let lastUpdateTime = null;
server.route("PUT", "/json", async (write, req) => {
	const { data, time } = JSON.parse(await req.body);
	if (!lastUpdateTime || time > lastUpdateTime) {
		lastUpdateTime = time;
		await fs.promises.writeFile(json, JSON.stringify(data), "utf-8");
		fs.promises.writeFile(output, createBlueWeb(data), "utf-8");
	}
	await write("null");
});

server.route("GET", "/file", async (write, req) => {
	await sendFile(write, path.join(
		imageRoot, req.url.searchParams.get("path")
	));
});

const resolvePath = relative => path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	relative
);

server.route("GET", "/icon", async write => {
	await sendFile(write, resolvePath("../blueweb-language-support/Icon.svg"));
});

server.route("GET", /(?:)/, async (write, req) => {
	await sendFile(write, resolvePath(req.url.pathname));
});

server.open().then(() => {
	console.log(`listening at ${server.url}/index.html...`);
});