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

		addEventListener("keydown", ({ key }) => {
			if (!this.editing.length) return;
			if (key === "@") {
				const mention = prompt("Mention @(...)?");
				if (mention) this.addTag(`@(${mention})`);
			} else if (key === "#") {
				const tag = prompt("Tag #...?");
				if (tag) this.addTag(`#${tag}`);
			} else if (key === "d") {
				const date = prompt("Tag #date(...)?");
				if (date) this.addTag(`#date(${date})`);
			} else if (key === "p") {
				const page = prompt("Tag #page(...)?");
				if (page) this.addTag(`#page(${page})`);
			} else if (key === "b") {
				if (this.isSharedTagName("#page")) {
					this.removeSharedTag("#page");
				} else {
					this.markBook();
				}
			}
		});
	}
	commit() {
		this.commitJSON(this.json);
	}
	createTagChip(element, tag) {
		return create(element, `tag-chip ${tag.startsWith("#") ? "tag" : "mention"}`, tag);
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
		for (const src of this.editing)
			this.json[src] ??= { tags: [] };
	}
	changeTags(src, action) {
		const info = this.json[src];
		const set = new Set(info.tags);
		action(set);
		info.tags = [...set];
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
			this.changeTags(src, set => {
				const wrong = [...set].find(tag => tag.startsWith(prefix));
				if (wrong) set.delete(wrong);
			});
		this.updateTags();
	}
	markBook() {
		this.makeEditable();
		const pages = this.editing.toSorted();
		for (let i = 0; i < pages.length; i++)
			this.changeTags(pages[i], tags => tags.add(`#page(${i + 1})`));
		this.updateTags();
	}
	addTag(tag) {
		tag = tag.trim();
		this.makeEditable();
		for (const src of this.editing)
			this.changeTags(src, tags => tags.add(tag));
		this.updateTags();
	}
	removeTag(tag) {
		this.makeEditable();
		for (const src of this.editing)
			this.changeTags(src, tags => tags.delete(tag));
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

		this.ui.innerHTML = "";
		
		for (const tag of this.tags) {
			const chip = this.createTagChip("button", tag);
			chip.addEventListener("click", () => {
				this.removeTag(tag);
			});
			this.ui.appendChild(chip);
		}
	}
	updateSelected() {
		this.editing = this.getEditing();

		this.updateEditUI();
	}
}