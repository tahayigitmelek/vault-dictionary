import { App } from "obsidian";
import { DictionaryMatcher } from "./dictionary-match";
import { showDictionaryTooltip } from "./tooltip";
import { DictionaryEntry, DictionaryPluginSettings, effectiveTriggerMode, highlightClasses, highlightColorStyle } from "./settings";
import { isFileExcluded } from "./exclusion";

const SKIP_INSIDE = 'code, pre, a, .math, .frontmatter, .dict-highlight';

export function dictionaryReadingModeProcessor(
	app: App,
	element: HTMLElement,
	matcher: DictionaryMatcher,
	sourcePath: string,
	settings: DictionaryPluginSettings,
	onEdit?: (entry: DictionaryEntry) => void
) {
	if (isFileExcluded(app, sourcePath, settings)) {
		return;
	}

	const walker = activeDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT, null);
	const nodesToProcess: Text[] = [];

	let node;
	while ((node = walker.nextNode())) {
		// skip text anywhere inside code (syntax-highlighted blocks nest spans in <code>), links, math and earlier highlights
		if (node.parentElement?.closest(SKIP_INSIDE)) {
			continue;
		}
		if (node.nodeValue && node.nodeValue.trim().length > 0) {
			nodesToProcess.push(node as Text);
		}
	}

	const triggerMode = effectiveTriggerMode(settings);

	for (const textNode of nodesToProcess) {
		const text = textNode.nodeValue || '';
		const matches = matcher.getMatches(text);

		if (matches.length === 0) continue;

		matches.sort((a, b) => a.start - b.start);

		const parent = textNode.parentNode;
		if (!parent || !textNode.parentNode) continue;

		try {
			const fragment = createFragment();
			let lastIndex = 0;

			for (const match of matches) {
				if (match.start > lastIndex) {
					fragment.appendChild(activeDocument.createTextNode(text.substring(lastIndex, match.start)));
				}

				const matchedWord = text.substring(match.start, match.end);
				const span = createSpan();
				span.className = highlightClasses(settings);
				const colorStyle = highlightColorStyle(settings);
				if (colorStyle) span.setAttribute('style', colorStyle);
				span.setText(matchedWord);

				const entry = match.entry;
				const open = () => showDictionaryTooltip(app, span, entry, { mode: triggerMode, onEdit, sourcePath });
				span.addEventListener(triggerMode === 'hover' ? 'mouseenter' : 'click', open);

				fragment.appendChild(span);
				lastIndex = match.end;
			}

			if (lastIndex < text.length) {
				fragment.appendChild(activeDocument.createTextNode(text.substring(lastIndex)));
			}

			if (textNode.parentNode) {
				textNode.parentNode.replaceChild(fragment, textNode);
			}
		} catch (e) {
			console.debug('vault-dictionary: Skipped DOM update due to concurrent modification', e);
		}
	}
}
