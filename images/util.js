const $ = query => document.querySelector(query);
const $$ = query => [...document.querySelectorAll(query)];

/**
 * @returns {HTMLElement}
 */
const create = (tag, className = "", text = undefined) => {
	const result = document.createElement(tag);
	result.className = className;
	if (text) result.textContent = text;
	return result;
};

const fetchJSON = async (method, endpoint, body = null) => {
	return (await fetch(endpoint, { body, method })).json();
};