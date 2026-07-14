import path from "node:path";
import fs from "node:fs";
import BlueWeb from "./web/blue.js";
import { getAllFiles } from "./directoryTree.js";

const [,, ...files] = process.argv;

const getSources = () => {
	return getAllFiles(files)
		.filter(file => path.extname(file) === ".blue")
		.map(file => ({ name: file, content: fs.readFileSync(file, "utf-8") }));
};

const web = new BlueWeb(getSources);
await web.reload();
export default web;