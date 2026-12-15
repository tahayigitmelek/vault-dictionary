import { App, Component, MarkdownRenderer, setIcon } from "obsidian";
import type { DictionaryEntry, TooltipTriggerMode } from "./settings";

/** How long the card stays after the mouse leaves, so it can move from the word onto the card. */
const HOVER_CLOSE_DELAY_MS = 180;
const GAP = 6;

let activeComponent: Component | null = null;
let activeCleanup: (() => void) | null = null;
let activeTargetEl: HTMLElement | null = null;

export interface TooltipOptions {
	mode?: TooltipTriggerMode;
	/** Shows an edit button in the card header. */
	onEdit?: (entry: DictionaryEntry) => void;
	/** Path of the note the word is in, so links in the definition resolve from there. */
	sourcePath?: string;
}

export function showDictionaryTooltip(
	app: App,
	targetEl: HTMLElement,
	entry: DictionaryEntry,
	options: TooltipOptions = {}
) {
	const mode = options.mode ?? 'click';
	if (activeTargetEl === targetEl && activeDocument.getElementById('dict-custom-tooltip-id')) {
		return;
	}

	closeDictionaryTooltip();

	const tooltip = createDiv({ cls: 'dict-custom-tooltip' });
	tooltip.id = 'dict-custom-tooltip-id';

	// header: the term, its other names, and an edit button
	const header = tooltip.createDiv({ cls: 'dict-tooltip-header' });
	const titles = header.createDiv({ cls: 'dict-tooltip-titles' });
	const [term, ...aliases] = entry.words;
	titles.createSpan({ cls: 'dict-tooltip-term', text: term ?? targetEl.textContent ?? '' });
	if (aliases.length > 0) {
		titles.createSpan({ cls: 'dict-tooltip-aliases', text: aliases.join(' · ') });
	}
	if (options.onEdit) {
		const edit = header.createDiv({ cls: 'clickable-icon dict-tooltip-edit', attr: { 'aria-label': 'Edit entry' } });
		setIcon(edit, 'pencil');
		edit.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();
			closeDictionaryTooltip();
			options.onEdit?.(entry);
		});
	}

	const body = tooltip.createDiv({ cls: 'dict-tooltip-body markdown-rendered' });
	const component = new Component();
	component.load();
	activeComponent = component;
	activeTargetEl = targetEl;
	void MarkdownRenderer.render(app, entry.description, body, options.sourcePath ?? '', component);

	activeDocument.body.appendChild(tooltip);
	position(tooltip, targetEl);

	let closeTimer = 0;
	const cancelClose = () => { window.clearTimeout(closeTimer); closeTimer = 0; };
	const scheduleClose = () => {
		cancelClose();
		closeTimer = window.setTimeout(() => closeDictionaryTooltip(), HOVER_CLOSE_DELAY_MS);
	};

	const onKeyDown = (e: KeyboardEvent) => {
		if (e.key === 'Escape') closeDictionaryTooltip();
	};
	const onPointerDown = (e: PointerEvent) => {
		const clicked = e.target as Node | null;
		if (clicked && (targetEl.contains(clicked) || tooltip.contains(clicked))) return;
		closeDictionaryTooltip();
	};

	activeDocument.addEventListener('keydown', onKeyDown);
	activeDocument.addEventListener('pointerdown', onPointerDown, true);
	if (mode === 'hover') {
		for (const el of [targetEl, tooltip]) {
			el.addEventListener('mouseleave', scheduleClose);
			el.addEventListener('mouseenter', cancelClose);
		}
	}

	activeCleanup = () => {
		cancelClose();
		activeDocument.removeEventListener('keydown', onKeyDown);
		activeDocument.removeEventListener('pointerdown', onPointerDown, true);
		for (const el of [targetEl, tooltip]) {
			el.removeEventListener('mouseleave', scheduleClose);
			el.removeEventListener('mouseenter', cancelClose);
		}
	};
}

/** Below the word, or above it when there is no room; always inside the window. */
function position(tooltip: HTMLElement, targetEl: HTMLElement) {
	const target = targetEl.getBoundingClientRect();
	const box = tooltip.getBoundingClientRect();
	const vw = activeWindow.innerWidth, vh = activeWindow.innerHeight;

	let top = target.bottom + GAP;
	if (top + box.height > vh - 8 && target.top - GAP - box.height > 8) top = target.top - GAP - box.height;
	const left = Math.min(Math.max(8, target.left), Math.max(8, vw - box.width - 8));

	tooltip.setCssStyles({ top: `${Math.max(8, top)}px`, left: `${left}px` });
	tooltip.addClass('is-visible');
}

export function closeDictionaryTooltip() {
	if (activeCleanup) {
		activeCleanup();
		activeCleanup = null;
	}
	if (activeComponent) {
		activeComponent.unload();
		activeComponent = null;
	}
	activeTargetEl = null;
	activeDocument.getElementById('dict-custom-tooltip-id')?.remove();
}
