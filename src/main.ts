import { Editor, MarkdownView, Notice, Plugin, debounce, normalizePath } from 'obsidian';
import { EditorView } from '@codemirror/view';
import { DEFAULT_SETTINGS, DictionaryPluginSettings, DictionarySettingTab, DictionaryEntry } from "./settings";
import { EntryModal } from "./entry-modal";
import { DictionaryMatcher } from "./dictionary-match";
import { dictionaryReadingModeProcessor } from "./reading-mode";
import { buildDictionaryLivePreview, dictionaryUpdateEffect } from "./live-preview";
import { closeDictionaryTooltip } from "./tooltip";
export default class DictionaryPlugin extends Plugin {
	settings: DictionaryPluginSettings;
	matcher: DictionaryMatcher;
	private settingTab?: DictionarySettingTab;
	/** Modification time of the dictionary file as we last read or wrote it. */
	private dictionaryMtime = 0;

	async onload() {
		await this.loadSettings();

		this.matcher = new DictionaryMatcher();

		await this.loadDictionaryData();

		// The dictionary lives in the config folder, which Obsidian does not watch for us.
		// Check its modification time when Obsidian gets focus back (edited in another app)
		// and every 30 seconds (synced from another device). Only the file's stats are read.
		this.registerDomEvent(window, 'focus', () => void this.reloadIfChangedOutside());
		this.registerInterval(window.setInterval(() => void this.reloadIfChangedOutside(), 30_000));

		this.updateDictionaryMatch();

		this.registerMarkdownPostProcessor((element, context) => {
			dictionaryReadingModeProcessor(this.app, element, this.matcher, context.sourcePath, this.settings, this.editEntry);
		});

		this.registerEditorExtension(buildDictionaryLivePreview(this.app, this.matcher, () => this.settings, this.editEntry));

		this.addCommand({
			id: 'refresh-dictionary',
			name: 'Refresh dictionary',
			callback: async () => {
				await this.loadDictionaryData();
				this.updateDictionaryMatch();
				new Notice('Dictionary references refreshed!');
			}
		});

		this.addCommand({
			id: 'add-selection',
			name: 'Add selection to dictionary',
			icon: 'book-plus',
			editorCheckCallback: (checking, editor) => {
				const text = this.wordForEditor(editor);
				if (!text) return false;
				if (!checking) this.addOrEdit(text);
				return true;
			}
		});

		// right-click in the editor: add the selection, or edit it when it is already a term
		this.registerEvent(
			this.app.workspace.on("editor-menu", (menu, editor) => {
				const selection = editor.getSelection().trim();
				if (!selection) return;
				const existing = this.matcher.lookup(selection);
				menu.addItem((item) => item
					.setTitle(existing ? "Edit dictionary entry" : "Add to dictionary")
					.setIcon(existing ? "pencil" : "book-plus")
					.onClick(() => this.addOrEdit(selection)));
			})
		);

		this.settingTab = new DictionarySettingTab(this.app, this);
		this.addSettingTab(this.settingTab);
	}

	/** Open the edit modal for an entry (used by the definition card). */
	editEntry = (entry: DictionaryEntry) => {
		new EntryModal(this.app, this, { entry }).open();
	};

	/** Edit the entry `text` belongs to, or start a new entry with it. */
	addOrEdit(text: string) {
		const entry = this.matcher.lookup(text);
		new EntryModal(this.app, this, entry ? { entry } : { initialWords: text }).open();
	}

	/** The selected text, or else the word at the cursor. */
	private wordForEditor(editor: Editor): string {
		const selection = editor.getSelection().trim();
		if (selection) return selection;
		const range = editor.wordAt(editor.getCursor());
		return range ? editor.getRange(range.from, range.to).trim() : '';
	}

	onunload() {
		closeDictionaryTooltip();
	}

	/** Redraw the highlights in every open note: style and color are part of each highlighted word. */
	applyHighlightStyles = debounce(() => this.updateDictionaryMatch(), 120, true);

	/** Save the options only; the dictionary file is left untouched. */
	async saveOptions() {
		await this.saveData({ ...this.settings, dictionary: [] });
	}

	async loadSettings() {
		 
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() as Partial<DictionaryPluginSettings>);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	private dictionaryPath() {
		return normalizePath(`${this.app.vault.configDir}/vault-dictionary.json`);
	}

	private async readDictionaryMtime(): Promise<number> {
		const stat = await this.app.vault.adapter.stat(this.dictionaryPath());
		return stat?.mtime ?? 0;
	}

	/** Reload the dictionary if its file was changed by something other than this plugin. */
	async reloadIfChangedOutside() {
		const mtime = await this.readDictionaryMtime();
		if (mtime === 0 || mtime === this.dictionaryMtime) return;
		await this.loadDictionaryData();
		this.updateDictionaryMatch();
	}

	async loadDictionaryData() {
		const filePath = normalizePath(`${this.app.vault.configDir}/vault-dictionary.json`);
		const oldFilePath = normalizePath(`${this.app.vault.configDir}/tym-dictionary.json`);
		const legacyFilePath = normalizePath('tym-dictionary.json');

		const existsLegacy = await this.app.vault.adapter.exists(legacyFilePath);
		const existsOld = await this.app.vault.adapter.exists(oldFilePath);
		const existsNew = await this.app.vault.adapter.exists(filePath);

		if (existsLegacy && !existsNew) {
			const content = await this.app.vault.adapter.read(legacyFilePath);
			await this.app.vault.adapter.write(filePath, content);
			await this.app.vault.adapter.remove(legacyFilePath);
		} else if (existsOld && !existsNew) {
			const oldContent = await this.app.vault.adapter.read(oldFilePath);
			await this.app.vault.adapter.write(filePath, oldContent);
			await this.app.vault.adapter.remove(oldFilePath);
		}

		const exists = await this.app.vault.adapter.exists(filePath);
		if (exists) {
			const content = await this.app.vault.adapter.read(filePath);
			try {
				 
				const parsed = JSON.parse(content) as unknown;
				if (Array.isArray(parsed)) {
					 
					this.settings.dictionary = parsed as DictionaryEntry[];
				}
			} catch (e) {
				console.error("Failed to parse dictionary JSON", e);
			}
		} else {
			await this.app.vault.adapter.write(filePath, JSON.stringify(this.settings.dictionary || [], null, 2));
		}
		this.dictionaryMtime = await this.readDictionaryMtime();
	}

	async saveDictionaryData() {
		await this.app.vault.adapter.write(this.dictionaryPath(), JSON.stringify(this.settings.dictionary, null, 2));
		this.dictionaryMtime = await this.readDictionaryMtime(); // our own write is not an outside change

		const settingsCopy = { ...this.settings, dictionary: [] };
		await this.saveData(settingsCopy);
	}

	updateDictionaryMatch() {
		this.matcher.buildRegex(this.settings.dictionary);
		// The settings list is built once and stored, so rebuild it after any change:
		// entries added from the editor, edited from a card, or changed outside.
		this.settingTab?.update();

		this.app.workspace.getLeavesOfType("markdown").forEach((leaf) => {
			const view = leaf.view as MarkdownView;
			if (view) {
				if (view.previewMode) {
					view.previewMode.rerender(true);
				}
				const editor = view.editor as Editor & { cm?: EditorView };
				if (editor && editor.cm) {
					const cm = editor.cm;
					try {
						cm.dispatch({
							effects: [dictionaryUpdateEffect.of(null)]
						});
					} catch (e) {
						console.error(e);
					}
				}
			}
		});
	}
}
