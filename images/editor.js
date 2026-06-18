class Editor {
	constructor(ui, json, commitJSON, getEditing, getTagContainer) {
		this.ui = ui;
		this.json = json;
		this.commitJSON = commitJSON;
		this.getEditing = getEditing;
		this.getTagContainer = getTagContainer;
		this.updateSelected();

		for (const src in json)
			this.updateImageTags(src);

		const addTag = (pre, post) => {
			const tag = prompt(`Tag ${pre}...${post}`);
			if (tag) this.add("tag", pre + tag + post);
		};

		addEventListener("keydown", ({ key }) => {
			if (!this.editing.length) return;
			if (key === "@") {
				addTag("@(", ")");
			} else if (key === "#") {
				addTag("#", "");
			} else if (key === "d") {
				addTag("#date(", ")");
			} else if (key === "p") {
				addTag("#page(", ")");
			} else if (key === "b") {
				if (this.isSharedTagName("#page")) {
					this.removeSharedTag("#page");
					this.removeSharedTag("#named-book");
					this.removeSharedTag("#unnamed-book");
				} else {
					const id = prompt("Create Named Book?")?.trim();
					this.markBook(id || Math.random().toString(36).slice(2), !!id);
				}
			} else if (key === "f") {
				const fact = prompt("Add fact?")?.trim();
				if (fact) this.add("fact", fact);
			}
		});
	}
	commit() {
		this.commitJSON(this.json);
	}
	createTagChip(element, tag) {
		const classes = ["tag-chip", tag.startsWith("#") ? "tag" : "mention"];
		
		if (tag.startsWith("#unnamed-book(")) {
			tag = "#unnamed-book";
		} else if (tag.startsWith("#named-book(")) {
			tag = tag.slice("#named-book(".length, -1);
			classes.push("title");
		} else if (tag.startsWith("#page(")) {
			tag = `Page ${tag.slice("#page(".length, -1)}`;
			classes.push("page");
		} else if (tag.startsWith("#date")) {
			tag = tag.slice("#date(".length, -1);
			classes.push("date");
		}

		return create(element, classes.join(" "), tag);
	}
	createFactChip(element, fact) {
		return create(element, "fact", fact);
	}
	updateImageTags(src) {
		const { tags } = this.json[src] ?? {
			tags: [],
			facts: []
		};
		const tagWrapper = this.getTagContainer(src);
		tagWrapper.innerHTML = "";
		for (const tag of [...tags].sort((a, b) => b.length - a.length)) {
			tagWrapper.appendChild(this.createTagChip("div", tag));
		}
	}
	updateTags() {
		this.commit();
		for (const src of this.editing)
			this.updateImageTags(src);
		this.updateEditUI();
	}
	makeEditable() {
		for (const src of this.editing) {
			this.json[src] ??= { };
			const info = this.json[src];
			info.tags ??= [];
			info.facts ??= [];
		}
	}
	change(src, key, action) {
		key += "s";
		const info = this.json[src];
		const set = new Set(info[key]);
		action(set);
		info[key] = [...set];
	}
	changeTags(src, action) {
		this.change(src, "tag", action);
	}
	changeFacts(src, action) {
		this.change(src, "fact", action);
	}
	isSharedTagName(name) {
		this.makeEditable();
		const prefix = `${name}(`;
		return this.editing.every(
			src => this.json[src].tags
				.some(tag => tag.startsWith(prefix))
		);
	}
	removeSharedTag(name) {
		const prefix = `${name}(`;
		this.makeEditable();
		for (const src of this.editing)
			this.change(src, "tag", set => {
				const wrong = [...set].find(tag => tag.startsWith(prefix));
				if (wrong) set.delete(wrong);
			});
		this.updateTags();
	}
	markBook(name, isNamed) {
		this.makeEditable();
		const pages = this.editing.toSorted();
		for (let i = 0; i < pages.length; i++)
			this.change(pages[i], "tag", tags => tags.add(`#page(${i + 1})`));
		
		if (isNamed) {
			this.add("tag", `#named-book(${name})`);
		} else {
			this.add("tag", `#unnamed-book(${name})`);
		}

		this.updateTags();
	}
	add(key, tag) {
		tag = tag.trim();
		this.makeEditable();
		for (const src of this.editing)
			this.change(src, key, tags => tags.add(tag));
		this.updateTags();
	}
	remove(key, tag) {
		this.makeEditable();
		for (const src of this.editing)
			this.change(src, key, tags => tags.delete(tag));
		this.updateTags();
	}
	updateEditUI() {
		if (this.editing.length) {
			this.tags = this.editing
				.map(src => new Set(this.json[src]?.tags))
				.reduce((a, b) => a.intersection(b));
		} else {
			this.tags = new Set();
		}

		if (this.editing.length === 1) {
			this.facts = new Set(this.json[this.editing[0]]?.facts);
		} else {
			this.facts = new Set();
		}

		this.ui.innerHTML = "";

		const tagWrapper = create("div", "tag-wrapper");
		
		for (const tag of this.tags) {
			const chip = this.createTagChip("button", tag);
			chip.addEventListener("click", () => {
				this.remove("tag", tag);
			});
			tagWrapper.appendChild(chip);
		}

		const factWrapper = create("div", "fact-wrapper");

		for (const fact of this.facts) {
			const chip = this.createFactChip("button", fact);
			chip.addEventListener("click", () => {
				this.remove("fact", fact);
			});
			factWrapper.appendChild(chip);
		}

		this.ui.appendChild(tagWrapper);
		this.ui.appendChild(factWrapper);
	}
	updateSelected() {
		this.editing = this.getEditing();

		this.updateEditUI();
	}
}