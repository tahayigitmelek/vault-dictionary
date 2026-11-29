import { Extension, StateEffect } from '@codemirror/state';
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from '@codemirror/view';
import { DictionaryMatcher } from './dictionary-match';
import { App, editorInfoField } from 'obsidian';
import { DictionaryPluginSettings } from './settings';
import { isFileExcluded } from './exclusion';
import { showDictionaryTooltip } from './tooltip';

export const dictionaryUpdateEffect = StateEffect.define<null>();

export function buildDictionaryLivePreview(
	app: App,
	matcher: DictionaryMatcher,
	getSettings: () => DictionaryPluginSettings
): Extension[] {

	const dictionaryMarkPlugin = ViewPlugin.fromClass(class {
		decorations: DecorationSet;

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

			const builder = new decorationsBuilder();
			for (const { from, to } of view.visibleRanges) {
				const text = view.state.doc.sliceString(from, to);
				const matches = matcher.getMatches(text);
				for (const match of matches) {
					builder.add(
						from + match.start,
						from + match.end,
						Decoration.mark({
							class: "dict-highlight dict-live-preview-mark",
							attributes: { "data-dict-desc": match.description }
						})
					);
				}
			}
			return builder.finish();
		}
	}, {
		decorations: v => v.decorations
	});

	const dictionaryEventPlugin = EditorView.domEventHandlers({
		click(event, _view) {
			if (getSettings().triggerMode !== 'click') return false;
			const target = event.target as HTMLElement;
			if (target && target.hasClass("dict-live-preview-mark") && target.dataset.dictDesc) {
				showDictionaryTooltip(app, target, target.dataset.dictDesc, 'click');
				event.preventDefault();
				return true;
			}
			return false;
		},
		mouseover(event, _view) {
			if (getSettings().triggerMode !== 'hover') return false;
			const target = event.target as HTMLElement;
			if (target && target.hasClass("dict-live-preview-mark") && target.dataset.dictDesc) {
				showDictionaryTooltip(app, target, target.dataset.dictDesc, 'hover');
				return true;
			}
			return false;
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
