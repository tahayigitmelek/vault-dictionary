import { App, Modal, Notice, Platform } from 'obsidian';
import type DictionaryPlugin from './main';
import { findConflictingWords, parseDictionaryWords } from './dictionary-match';
import type { DictionaryEntry } from './settings';

interface EntryModalOptions {
	/** The entry to edit. Leave out to add a new entry. */
	entry?: DictionaryEntry;
	/** Words to start with when adding, such as the selected text. */
	initialWords?: string;
	/** Called after the entry was added, changed or deleted. */
	onChange?: () => void;
}

/** One modal to add a dictionary entry or edit (and delete) an existing one. */
export class EntryModal extends Modal {
	private readonly entry?: DictionaryEntry;
	private readonly onChange?: () => void;
	private words: string;
	private description: string;

	constructor(app: App, private readonly plugin: DictionaryPlugin, options: EntryModalOptions = {}) {
		super(app);
		this.entry = options.entry;
		this.onChange = options.onChange;
		this.words = options.entry ? options.entry.words.join(', ') : (options.initialWords ?? '');
		this.description = options.entry?.description ?? '';
	}

	onOpen() {
		const { contentEl, modalEl } = this;
		modalEl.addClass('dict-entry-modal');
		this.setTitle(this.entry ? 'Edit dictionary entry' : 'Add to dictionary');

		const wordsInput = this.field(contentEl, 'Words', 'Separate aliases with commas.', 'Spring, Spring Boot', this.words, 2,
			(value) => { this.words = value; });
		const descInput = this.field(contentEl, 'Definition', 'Markdown is supported.', 'What does it mean?', this.description, 5,
			(value) => { this.description = value; });

		for (const input of [wordsInput, descInput]) {
			input.addEventListener('keydown', (event: KeyboardEvent) => {
				if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
					event.preventDefault();
					void this.save();
				}
			});
		}

		const buttons = contentEl.createDiv({ cls: 'modal-button-container' });
		if (this.entry) {
			const del = buttons.createEl('button', { text: 'Delete', cls: 'mod-warning dict-modal-delete' });
			del.onclick = () => void this.remove();
		}
		buttons.createEl('button', { text: 'Cancel' }).onclick = () => this.close();
		const save = buttons.createEl('button', { text: this.entry ? 'Save' : 'Add', cls: 'mod-cta' });
		save.onclick = () => void this.save();

		// a selection usually is the word: go straight to its definition (on phones, don't pop the keyboard)
		if (!Platform.isMobile) window.setTimeout(() => (this.words ? descInput : wordsInput).focus(), 30);
	}

	onClose() {
		this.contentEl.empty();
	}

	private field(
		parent: HTMLElement, label: string, hint: string, placeholder: string, value: string, rows: number,
		onInput: (value: string) => void,
	): HTMLTextAreaElement {
		const field = parent.createDiv({ cls: 'dict-modal-field' });
		const head = field.createDiv({ cls: 'dict-modal-label' });
		head.createSpan({ text: label });
		head.createSpan({ text: hint, cls: 'dict-modal-hint' });
		const input = field.createEl('textarea', { cls: 'dict-modal-input' });
		input.rows = rows;
		input.placeholder = placeholder;
		input.value = value;
		input.addEventListener('input', () => onInput(input.value));
		return input;
	}

	private async save() {
		const words = parseDictionaryWords(this.words);
		const description = this.description.trim();
		if (words.length === 0 || !description) {
			new Notice('Add at least one word and a definition.');
			return;
		}

		const dictionary = this.plugin.settings.dictionary;
		const conflicts = findConflictingWords(dictionary, words, this.entry);
		if (conflicts.length > 0) {
			new Notice(`Already in the dictionary: ${conflicts.join(', ')}`);
			return;
		}

		if (this.entry) {
			this.entry.words = words;
			this.entry.description = description;
		} else {
			dictionary.unshift({ words, description });
		}
		await this.plugin.saveDictionaryData();
		this.plugin.updateDictionaryMatch();
		new Notice(this.entry ? `Updated ${words[0]}` : `Added ${words[0]} to the dictionary`);
		this.close();
		this.onChange?.();
	}

	private async remove() {
		if (!this.entry) return;
		const dictionary = this.plugin.settings.dictionary;
		const index = dictionary.indexOf(this.entry);
		if (index > -1) dictionary.splice(index, 1);
		await this.plugin.saveDictionaryData();
		this.plugin.updateDictionaryMatch();
		new Notice(`Removed ${this.entry.words[0] ?? 'entry'} from the dictionary`);
		this.close();
		this.onChange?.();
	}
}
