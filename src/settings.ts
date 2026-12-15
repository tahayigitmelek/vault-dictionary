import {
	App,
	PluginSettingTab,
	SettingDefinitionItem,
	Notice,
	Platform,
	normalizePath
} from "obsidian";
import DictionaryPlugin from "./main";
import { foldCase, parseDictionaryWords } from "./dictionary-match";
import { EntryModal } from "./entry-modal";

export { findConflictingWords, parseDictionaryWords } from "./dictionary-match";

export interface DictionaryEntry {
	words: string[];
	description: string;
}

export type TooltipTriggerMode = 'click' | 'hover';
export type HighlightStyleMode = 'dashed' | 'solid' | 'background' | 'both';

const HIGHLIGHT_STYLES: readonly HighlightStyleMode[] = ['dashed', 'solid', 'background', 'both'];

/** Classes for one highlighted word: each word carries its own style, so a change shows as soon as notes redraw. */
export function highlightClasses(settings: Pick<DictionaryPluginSettings, 'highlightStyle'>): string {
	const style = HIGHLIGHT_STYLES.includes(settings.highlightStyle) ? settings.highlightStyle : 'dashed';
	return `dict-highlight dict-style-${style}`;
}

/** Inline style for a custom highlight color, or '' to follow the theme accent. */
export function highlightColorStyle(settings: Pick<DictionaryPluginSettings, 'highlightColor'>): string {
	return /^#[0-9a-f]{3,8}$/i.test(settings.highlightColor) ? `--dict-highlight-color: ${settings.highlightColor}` : '';
}

export interface DictionaryPluginSettings {
	dictionary: DictionaryEntry[];
	triggerMode: TooltipTriggerMode;
	excludedFolders: string[];
	excludedTags: string[];
	highlightStyle: HighlightStyleMode;
	highlightColor: string;
}

export const DEFAULT_SETTINGS: DictionaryPluginSettings = {
	dictionary: [],
	triggerMode: 'click',
	excludedFolders: [],
	excludedTags: [],
	highlightStyle: 'dashed',
	highlightColor: ''
};

export function normalizeTag(tag: string): string {
	return tag.trim().replace(/^#/, '').toLowerCase();
}

/**
 * The trigger actually used: "hover" needs a mouse, so phones and tablets
 * (no hover-capable pointer) open definitions on tap instead.
 */
export function effectiveTriggerMode(settings: DictionaryPluginSettings): TooltipTriggerMode {
	if (settings.triggerMode !== 'hover') return 'click';
	const canHover = !Platform.isMobile && activeWindow.matchMedia('(hover: hover)').matches;
	return canHover ? 'hover' : 'click';
}

export class DictionarySettingTab extends PluginSettingTab {
	plugin: DictionaryPlugin;

	constructor(app: App, plugin: DictionaryPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getControlValue(key: string): unknown {
		switch (key) {
			case 'triggerMode':
				return this.plugin.settings.triggerMode;
			case 'highlightStyle':
				return this.plugin.settings.highlightStyle;
			case 'excludedFolders':
				return this.plugin.settings.excludedFolders.join(', ');
			case 'excludedTags':
				return this.plugin.settings.excludedTags.join(', ');
			default:
				return undefined;
		}
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		switch (key) {
			case 'triggerMode':
				this.plugin.settings.triggerMode = value as TooltipTriggerMode;
				await this.plugin.saveDictionaryData();
				this.plugin.updateDictionaryMatch();
				break;
			case 'highlightStyle':
				this.plugin.settings.highlightStyle = value as HighlightStyleMode;
				await this.plugin.saveOptions();
				this.plugin.applyHighlightStyles();
				break;
			case 'excludedFolders':
				this.plugin.settings.excludedFolders = parseDictionaryWords(typeof value === 'string' ? value : '')
					.map(folder => normalizePath(folder));
				await this.plugin.saveDictionaryData();
				this.plugin.updateDictionaryMatch();
				break;
			case 'excludedTags':
				this.plugin.settings.excludedTags = parseDictionaryWords(typeof value === 'string' ? value : '')
					.map(tag => normalizeTag(tag))
					.filter(tag => tag.length > 0);
				await this.plugin.saveDictionaryData();
				this.plugin.updateDictionaryMatch();
				break;
		}
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const plugin = this.plugin;
		const dictionary = plugin.settings.dictionary;
		dictionary.sort((a, b) => (a.words[0] || '').localeCompare(b.words[0] || ''));
		const refresh = () => this.update();

		return [
			{
				type: 'group',
				heading: 'Appearance',
				items: [
					{
						name: 'Open definitions on',
						desc: 'Click or hover over a highlighted word. Touch screens always use tap.',
						control: {
							type: 'dropdown',
							key: 'triggerMode',
							options: { click: 'Click', hover: 'Hover' }
						}
					},
					{
						name: 'Highlight style',
						desc: 'How dictionary words are marked in your notes.',
						control: {
							type: 'dropdown',
							key: 'highlightStyle',
							options: {
								dashed: 'Dashed underline',
								solid: 'Solid underline',
								background: 'Background',
								both: 'Underline and background'
							}
						}
					},
					{
						name: 'Highlight color',
						desc: 'Leave unset to follow your theme accent color.',
						render: (setting) => {
							setting.addColorPicker(picker => picker
								.setValue(plugin.settings.highlightColor || '#7c3aed')
								.onChange(async (value) => {
									plugin.settings.highlightColor = value;
									plugin.applyHighlightStyles();
									await plugin.saveOptions();
								}));
							setting.addExtraButton(btn => btn
								.setIcon('rotate-ccw')
								.setTooltip('Use theme accent color')
								.onClick(async () => {
									plugin.settings.highlightColor = '';
									plugin.applyHighlightStyles();
									await plugin.saveOptions();
									refresh();
								}));
						}
					}
				]
			},
			{
				type: 'group',
				heading: 'Exclusions',
				items: [
					{
						name: 'Excluded folders',
						desc: 'Notes in these folders are never highlighted. Separate with commas.',
						control: { type: 'textarea', key: 'excludedFolders', placeholder: 'Templates, Archive' }
					},
					{
						name: 'Excluded tags',
						desc: 'Notes with these frontmatter tags are never highlighted. Separate with commas.',
						control: { type: 'textarea', key: 'excludedTags', placeholder: 'private, draft' }
					}
				]
			},
			{
				type: 'list',
				cls: 'dict-entries-list',
				heading: `Entries (${dictionary.length})`,
				emptyState: 'No entries yet. Select a word in a note and run "Add selection to dictionary", or use the + button.',
				search: {
					placeholder: 'Search entries',
					match: (def, query) => {
						const q = query.trim();
						if (!q) return true;
						const texts = [def.name, ...(def.aliases ?? [])];
						return (['turkish', 'english'] as const).some(rules =>
							texts.some(t => foldCase(t, rules).includes(foldCase(q, rules))));
					}
				},
				addItem: {
					name: 'Add entry',
					action: () => new EntryModal(this.app, plugin, { onChange: refresh }).open()
				},
				onDelete: (index) => {
					const removed = dictionary.splice(index, 1)[0];
					void plugin.saveDictionaryData().then(() => {
						plugin.updateDictionaryMatch();
						if (removed) new Notice(`Removed ${removed.words[0] ?? 'entry'}`);
						refresh();
					});
				},
				items: dictionary.map(entry => ({
					name: entry.words.join(', '),
					desc: summarize(entry.description),
					aliases: [entry.description],
					action: () => new EntryModal(this.app, plugin, { entry, onChange: refresh }).open()
				}))
			},
			{
				type: 'group',
				heading: 'Storage',
				items: [
					{
						name: 'Dictionary file',
						desc: `${this.app.vault.configDir}/vault-dictionary.json`,
						searchable: false
					}
				]
			}
		];
	}
}

/** First line of a definition as plain text, short enough for a settings row. */
function summarize(markdown: string, max = 110): string {
	const line = markdown.split('\n').map(l => l.trim()).find(l => l.length > 0) ?? '';
	const plain = line
		.replace(/!?\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/[*_~`=>#]+/g, '')
		.trim();
	return plain.length > max ? `${plain.slice(0, max - 1)}…` : plain;
}
