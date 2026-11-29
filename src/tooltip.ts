import { App, Component, MarkdownRenderer } from "obsidian";
import { TooltipTriggerMode } from "./settings";

let activeComponent: Component | null = null;
let activeCleanup: (() => void) | null = null;
let activeTargetEl: HTMLElement | null = null;

export function showDictionaryTooltip(
	app: App,
	targetEl: HTMLElement,
	description: string,
	mode: TooltipTriggerMode = 'click'
) {
	if (activeTargetEl === targetEl && activeDocument.getElementById('dict-custom-tooltip-id')) {
		return;
	}

	closeDictionaryTooltip();

	const tooltip = createDiv();
	tooltip.addClass('dict-custom-tooltip');
	tooltip.id = 'dict-custom-tooltip-id';

	const component = new Component();
	component.load();
	activeComponent = component;
	activeTargetEl = targetEl;
	void MarkdownRenderer.render(app, description, tooltip, '', component);

	activeDocument.body.appendChild(tooltip);

	const targetRect = targetEl.getBoundingClientRect();
	const tooltipRect = tooltip.getBoundingClientRect();

	let top = targetRect.bottom + 5;
	let left = targetRect.left;

	if (left + tooltipRect.width > window.innerWidth) {
		left = window.innerWidth - tooltipRect.width - 10;
	}
	left = Math.max(10, left);

	if (top + tooltipRect.height > window.innerHeight) {
		top = targetRect.top - tooltipRect.height - 5;
	}
	top = Math.max(10, top);

	tooltip.style.top = `${top}px`;
	tooltip.style.left = `${left}px`;
	tooltip.setCssStyles({ opacity: '1' });

	const onKeyDown = (e: KeyboardEvent) => {
		if (e.key === 'Escape') {
			closeDictionaryTooltip();
		}
	};

	const onMouseOut = (e: MouseEvent) => {
		const toElement = e.relatedTarget as Node | null;
		if (toElement && (targetEl.contains(toElement) || tooltip.contains(toElement))) {
			return;
		}
		closeDictionaryTooltip();
	};

	const onPointerDown = (e: PointerEvent) => {
		const clicked = e.target as Node | null;
		if (clicked && (targetEl.contains(clicked) || tooltip.contains(clicked))) {
			return;
		}
		closeDictionaryTooltip();
	};

	activeDocument.addEventListener('keydown', onKeyDown);
	if (mode === 'hover') {
		targetEl.addEventListener('mouseout', onMouseOut);
		tooltip.addEventListener('mouseout', onMouseOut);
	} else {
		activeDocument.addEventListener('pointerdown', onPointerDown, true);
	}

	activeCleanup = () => {
		activeDocument.removeEventListener('keydown', onKeyDown);
		targetEl.removeEventListener('mouseout', onMouseOut);
		tooltip.removeEventListener('mouseout', onMouseOut);
		activeDocument.removeEventListener('pointerdown', onPointerDown, true);
	};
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

	const existing = activeDocument.getElementById('dict-custom-tooltip-id');
	if (existing) {
		existing.remove();
	}
}
