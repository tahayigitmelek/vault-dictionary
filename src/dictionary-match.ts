import type { DictionaryEntry } from "./settings";

export interface DictionaryMatch {
	start: number;
	end: number;
	word: string;
	description: string;
}

export class DictionaryMatcher {
	private regex: RegExp | null = null;
	private wordToDescriptionTarget: Map<string, string> = new Map();

	public buildRegex(dictionary: DictionaryEntry[]) {
		this.wordToDescriptionTarget.clear();
		const entries: { raw: string; escaped: string }[] = [];

		for (const entry of dictionary) {
			const description = entry.description;
			for (const word of entry.words) {
				const normalizedLower = word.normalize('NFC').trim().toLowerCase();
				if (normalizedLower.length > 0 && !this.wordToDescriptionTarget.has(normalizedLower)) {
					this.wordToDescriptionTarget.set(normalizedLower, description);
					entries.push({
						raw: normalizedLower,
						escaped: this.escapeRegExp(normalizedLower)
					});
				}
			}
		}

		if (entries.length === 0) {
			this.regex = null;
			return;
		}

		entries.sort((a, b) => b.raw.length - a.raw.length);

		const boundaryChars = '[\\p{L}\\p{N}\\p{M}_]';
		const pattern = `(?<!${boundaryChars})(${entries.map(e => e.escaped).join('|')})(?!${boundaryChars})`;
		this.regex = new RegExp(pattern, 'giu');
	}

	public getMatches(text: string): DictionaryMatch[] {
		if (!this.regex) return [];

		const { normalizedText, nfcToOrig } = this.normalizeWithOffsetMap(text);

		const excludedRanges: { start: number; end: number }[] = [];
		const linkRegex = /\[\[.*?\]\]/g;
		let linkMatch;
		while ((linkMatch = linkRegex.exec(normalizedText)) !== null) {
			excludedRanges.push({ start: linkMatch.index, end: linkMatch.index + linkMatch[0].length });
		}

		const matches: DictionaryMatch[] = [];
		let match;
		this.regex.lastIndex = 0;

		while ((match = this.regex.exec(normalizedText)) !== null) {
			const normStart = match.index;
			const normEnd = match.index + match[0].length;

			const isExcluded = excludedRanges.some(range => normStart >= range.start && normEnd <= range.end);
			if (isExcluded) continue;

			const matchedText = match[1];
			if (!matchedText) continue;
			const lowerMatch = matchedText.normalize('NFC').toLowerCase();
			const description = this.wordToDescriptionTarget.get(lowerMatch);

			if (description) {
				const start = nfcToOrig ? (nfcToOrig[normStart] ?? normStart) : normStart;
				const end = nfcToOrig ? (nfcToOrig[normEnd] ?? normEnd) : normEnd;

				matches.push({
					start,
					end,
					word: text.substring(start, end),
					description
				});
			}
		}

		return matches;
	}

	private normalizeWithOffsetMap(text: string): { normalizedText: string; nfcToOrig: number[] | null } {
		const normalizedText = text.normalize('NFC');
		if (normalizedText === text) {
			return { normalizedText, nfcToOrig: null };
		}

		const nfcToOrig: number[] = [];
		const clusterRegex = /\P{M}\p{M}*|\p{M}+/gu;
		let clusterMatch;

		while ((clusterMatch = clusterRegex.exec(text)) !== null) {
			const origStart = clusterMatch.index;
			const nfcChunk = clusterMatch[0].normalize('NFC');
			for (let i = 0; i < nfcChunk.length; i++) {
				nfcToOrig.push(origStart);
			}
		}
		nfcToOrig.push(text.length);

		return { normalizedText, nfcToOrig };
	}

	private escapeRegExp(value: string): string {
		return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}
}
