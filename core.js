import BlueWeb from "./blue.js";

const [,, ...files] = process.argv;

export default new BlueWeb(files);