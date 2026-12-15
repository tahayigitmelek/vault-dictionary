import { Extension, StateEffect, Text } from '@codemirror/state';
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from '@codemirror/view';
import { DictionaryMatcher, findMarkdownExclusions, TextRange } from './dictionary-match';
import { App, editorInfoField } from 'obsidian';
import { DictionaryEntry, DictionaryPluginSettings, effectiveTriggerMode, highlightClasses, highlightColorStyle } from './settings';
import { isFileExcluded } from './exclusion';
import { showDictionaryTooltip } from './tooltip';

export const dictionaryUpdateEffect = StateEffect.define<null>();

export function buildDictionaryLivePreview(
	app: App,
	matcher: DictionaryMatcher,
	getSettings: () => DictionaryPluginSettings,
	onEdit?: (entry: DictionaryEntry) => void
): Extension[] {

	const dictionaryMarkPlugin = ViewPlugin.fromClass(class {
		decorations: DecorationSet;
		/** Code, links, URLs and frontmatter of the whole note, recomputed only when the note changes. */
		private exclusions: TextRange[] = [];
		private exclusionsDoc: Text | null = null;

		constructor(view: EditorView) {
			this.decorations = this.buildDecorations(view);
		}

		update(update: ViewUpdate) {
			const hasUpdateEffect = update.transactions.some(tr => tr.effects.some(e => e.is(dictionaryUpdateEffect)));
			if (update.docChanged || update.viewportChanged || hasUpdateEffect) {
				this.decorations = this.buildDecorations(update.view);
			}
		}

		destroy() { }

		private buildDecorations(view: EditorView): DecorationSet {
			const filePath = view.state.field(editorInfoField, false)?.file?.path;
			if (isFileExcluded(app, filePath, getSettings())) {
				return Decoration.none;
			}

			const doc = view.state.doc;
			if (doc !== this.exclusionsDoc) {
				this.exclusions = findMarkdownExclusions(doc.toString());
				this.exclusionsDoc = doc;
			}

			const builder = new decorationsBuilder();
			const settings = getSettings();
			const colorStyle = highlightColorStyle(settings);
			const markClass = `${highlightClasses(settings)} dict-live-preview-mark`;
			for (const { from, to } of view.visibleRanges) {
				const text = doc.sliceString(from, to);
				// exclusions overlapping this slice, in slice offsets
				const excluded = this.exclusions
					.filter(r => r.end > from && r.start < to)
					.map(r => ({ start: r.start - from, end: r.end - from }));
				const matches = matcher.getMatches(text, excluded);
				for (const match of matches) {
					builder.add(
						from + match.start,
						from + match.end,
						Decoration.mark({
							class: markClass,
							attributes: colorStyle ? { "data-dict-word": match.word, style: colorStyle } : { "data-dict-word": match.word }
						})
					);
				}
			}
			return builder.finish();
		}
	}, {
		decorations: v => v.decorations
	});

	/** Open the card for a highlighted word under the event, if any. */
	const openFor = (event: Event, view: EditorView, mode: 'click' | 'hover'): boolean => {
		if (effectiveTriggerMode(getSettings()) !== mode) return false;
		const mark = (event.target as HTMLElement | null)?.closest<HTMLElement>('.dict-live-preview-mark');
		const entry = mark?.dataset.dictWord ? matcher.lookup(mark.dataset.dictWord) : undefined;
		if (!mark || !entry) return false;
		const sourcePath = view.state.field(editorInfoField, false)?.file?.path;
		showDictionaryTooltip(app, mark, entry, { mode, onEdit, sourcePath });
		return true;
	};

	const dictionaryEventPlugin = EditorView.domEventHandlers({
		click(event, view) {
			if (!openFor(event, view, 'click')) return false;
			event.preventDefault();
			return true;
		},
		mouseover(event, view) {
			return openFor(event, view, 'hover');
		}
	});

	return [dictionaryMarkPlugin, dictionaryEventPlugin];
}

class decorationsBuilder {
	private marks: { from: number, to: number, value: Decoration }[] = [];

	add(from: number, to: number, value: Decoration) {
		this.marks.push({ from, to, value });
	}

	finish(): DecorationSet {
		this.marks.sort((a, b) => a.from - b.from);
		return Decoration.set(this.marks);
	}
}
