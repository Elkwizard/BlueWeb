const getClassHolder = cls =>{ 
	return document.getElementsByClassName(cls)[0];
}

const removeClassHolder = cls => {
	getClassHolder(cls)?.classList.remove(cls);
};

const setClassHolder = (tag, cls) => {
	removeClassHolder(cls);
	tag.classList.add(cls);
};

const cards = [];
const srcToCard = new Map();
const cardToSrc = new Map();

let selectMode = null;

addEventListener("mouseup", event => {
	if (event.button === 2) {
		selectMode = null;
		// if (oneSelected()) 
		// 	setShown(getSelected()[0]);
	}
});

const getSelected = () => $$(".selected");
const oneSelected = () => getSelected().length === 1;
const getShown = () => getClassHolder("shown");
const getShownIndex = () => +getShown()?.dataset.index;
const isSelected = card => card.classList.contains("selected");
const setShown = card => {
	setClassHolder(card, "shown");
	if (getSelected().length && !isSelected(card))
		deselect();
	updateEditContext();
};
const removeShown = () => {
	removeClassHolder("shown");
	updateEditContext();
};
const deselect = () => {
	getSelected().forEach(card => card.classList.remove("selected"));
	updateEditContext();
};
const applySelect = card => {
	if (selectMode !== null) {
		card.classList.toggle("selected", selectMode);
		updateEditContext();
	}
};

function showIndex(index) {
	if (isNaN(index)) return;
	const card = cards[(index + cards.length) % cards.length];
	setShown(card);
}

function getEditing() {
	const shown = getShown();
	const selected = getSelected();
	
	if (selected.length) return selected.map(card => cardToSrc.get(card));
	if (shown) return [cardToSrc.get(shown)];
	return [];
}

let editor;

async function updateEditContext() {
	await editor?.updateSelected();
}

addEventListener("load", async () => {
	const images = await fetchJSON("GET", "/images");
	
	window.addEventListener("keydown", ({ key }) => {
		const shown = getShown();
		if (key === "Escape") {
			if (shown) {
				removeShown();
			} else {
				deselect();
			}
		} else if (key === "ArrowRight") {
			showIndex(getShownIndex() + 1);
		} else if (key === "ArrowLeft") {
			showIndex(getShownIndex() - 1);
		} else if (key === "r") {
			showIndex(Math.floor(Math.random() * cards.length));
		} else if (key === "c") {
			navigator.clipboard.writeText(getEditing().sort().join("\n"));
		} else if (key === "h") {
			document.body.classList.toggle("hidden-tags");
		} else if (key === "z") {
			document.body.classList.toggle("zoomed-out");
		} else if (key === "u") {
			document.body.classList.toggle("untagged");
		}
	});
	
	const wrapper = $("#wrapper");
	for (let i = 0; i < images.length; i++) {
		const src = images[i];
		const card = create("div", "card");
		const tagWrapper = create("div", "tags");
		const img = create("img");
		srcToCard.set(src, card);
		cardToSrc.set(card, src);
		cards.push(card);
		img.src = `/file?${new URLSearchParams({ path: src })}`;
		card.dataset.index = i;
		card.addEventListener("mousedown", e => {
			if (e.button === 2) {
				if ((getShown() ?? card) !== card) {
					removeShown();
					deselect();
				} else {
					selectMode = !isSelected(card);
					if (!e.shiftKey) deselect();
					applySelect(card);
				}
			}
		});
		card.addEventListener("contextmenu", e => {
			e.preventDefault();
		});
		card.addEventListener("mouseenter", () => {
			applySelect(card);
		});
		card.addEventListener("click", () => {
			if (getShown()) {
				removeShown();
			} else {
				setShown(card);
			}
		});
		card.appendChild(img);
		card.appendChild(tagWrapper);
		wrapper.appendChild(card);
	}
	
	editor = new Editor($("#tags"), await fetchJSON("GET", "/json"), async json => {
		await fetchJSON("PUT", "/json", JSON.stringify({
			data: json,
			time: Date.now()
		}));
	}, getEditing, src => srcToCard.get(src).querySelector(".tags"));
});