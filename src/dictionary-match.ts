import type { DictionaryEntry } from "./settings";

export interface DictionaryMatch {
	start: number;
	end: number;
	word: string;
	description: string;
	/** The dictionary entry the word belongs to. */
	entry: DictionaryEntry;
}

/**
 * Case folding that keeps the text length, so match offsets stay valid.
 * Turkish rules: I <-> ı and İ <-> i. English rules: I <-> i (and İ -> i).
 * Text is matched under both, so "Işık" finds "ışık" and "API" finds "api",
 * while "kir" and "kır" stay different words.
 */
export type CaseRules = 'turkish' | 'english';

export function foldCase(text: string, rules: CaseRules): string {
	let out = '';
	for (const ch of text) {
		if (ch === 'İ') { out += 'i'; continue; }
		if (ch === 'I') { out += rules === 'turkish' ? 'ı' : 'i'; continue; }
		const lower = ch.toLowerCase();
		out += lower.length === ch.length ? lower : ch;
	}
	return out;
}

const CASE_RULES: CaseRules[] = ['turkish', 'english'];

export class DictionaryMatcher {
	/** One regex and lookup table per set of case rules. */
	private passes: { rules: CaseRules; regex: RegExp; entries: Map<string, DictionaryEntry> }[] = [];

	public buildRegex(dictionary: DictionaryEntry[]) {
		this.passes = [];
		const boundaryChars = '[\\p{L}\\p{N}\\p{M}_]';

		for (const rules of CASE_RULES) {
			const entries = new Map<string, DictionaryEntry>();
			for (const entry of dictionary) {
				for (const word of entry.words) {
					const key = foldCase(word.normalize('NFC').trim(), rules);
					if (key.length > 0 && !entries.has(key)) entries.set(key, entry);
				}
			}
			if (entries.size === 0) continue;

			const keys = [...entries.keys()].sort((a, b) => b.length - a.length);
			// the word must not follow a letter: instead of a lookbehind (unsupported before iOS 16.4)
			// the character before it is captured in group 1 and skipped
			const pattern = `(^|[^\\p{L}\\p{N}\\p{M}_])(${keys.map(k => this.escapeRegExp(k)).join('|')})(?!${boundaryChars})`;
			this.passes.push({ rules, regex: new RegExp(pattern, 'gu'), entries });
		}
	}

	/** The entry a word belongs to, with the same case rules as matching. */
	public lookup(word: string): DictionaryEntry | undefined {
		const w = word.normalize('NFC').trim();
		for (const pass of this.passes) {
			const entry = pass.entries.get(foldCase(w, pass.rules));
			if (entry) return entry;
		}
		return undefined;
	}

	/**
	 * Dictionary words in `text`, in order and without overlaps (longest wins).
	 * `excluded` are extra ranges of `text` (original offsets) where nothing may match, such as code.
	 */
	public getMatches(text: string, excluded: { start: number; end: number }[] = []): DictionaryMatch[] {
		if (this.passes.length === 0) return [];

		const { normalizedText, nfcToOrig } = this.normalizeWithOffsetMap(text);
		const toOrig = (i: number) => (nfcToOrig ? (nfcToOrig[i] ?? i) : i);

		const excludedRanges: { start: number; end: number }[] = [];
		const linkRegex = /\[\[.*?\]\]/g;
		let linkMatch;
		while ((linkMatch = linkRegex.exec(normalizedText)) !== null) {
			excludedRanges.push({ start: linkMatch.index, end: linkMatch.index + linkMatch[0].length });
		}
		const isExcluded = (normStart: number, normEnd: number) => {
			if (excludedRanges.some(r => normStart >= r.start && normEnd <= r.end)) return true;
			const start = toOrig(normStart), end = toOrig(normEnd);
			return excluded.some(r => start < r.end && end > r.start);
		};

		// candidates from every pass; then keep the earliest, longest ones that don't overlap
		const candidates: { normStart: number; normEnd: number; entry: DictionaryEntry }[] = [];
		for (const pass of this.passes) {
			const folded = foldCase(normalizedText, pass.rules);
			pass.regex.lastIndex = 0;
			let match;
			while ((match = pass.regex.exec(folded)) !== null) {
				const before = match[1] ?? '';
				const matched = match[2];
				if (!matched) continue;
				const entry = pass.entries.get(matched);
				if (!entry) continue;
				const normStart = match.index + before.length;
				candidates.push({ normStart, normEnd: normStart + matched.length, entry });
			}
		}
		candidates.sort((a, b) => a.normStart - b.normStart || (b.normEnd - b.normStart) - (a.normEnd - a.normStart));

		const matches: DictionaryMatch[] = [];
		let lastEnd = -1;
		for (const c of candidates) {
			if (c.normStart < lastEnd || isExcluded(c.normStart, c.normEnd)) continue;
			const start = toOrig(c.normStart);
			const end = toOrig(c.normEnd);
			matches.push({ start, end, word: text.substring(start, end), description: c.entry.description, entry: c.entry });
			lastEnd = c.normEnd;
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

export function parseDictionaryWords(value: string): string[] {
	return value
		.split(/[,\n]/)
		.map(word => word.trim())
		.filter(word => word.length > 0);
}

/**
 * Words from `candidateWords` that are already in the dictionary (or repeated in the list),
 * using the same case rules as matching: "İstanbul" = "istanbul", but "kır" != "kir".
 */
export function findConflictingWords(
	dictionary: DictionaryEntry[],
	candidateWords: string[],
	excludeEntry?: DictionaryEntry
): string[] {
	const keysOf = (word: string) => {
		const w = word.normalize('NFC').trim();
		return w ? CASE_RULES.map(rules => `${rules}:${foldCase(w, rules)}`) : [];
	};

	const existing = new Set<string>();
	for (const entry of dictionary) {
		if (excludeEntry && entry === excludeEntry) continue;
		for (const word of entry.words) keysOf(word).forEach(k => existing.add(k));
	}

	const conflicts: string[] = [];
	const seen = new Set<string>();
	for (const word of candidateWords) {
		const keys = keysOf(word);
		if (keys.length === 0) continue;
		if (keys.some(k => existing.has(k) || seen.has(k))) conflicts.push(word);
		keys.forEach(k => seen.add(k));
	}
	return conflicts;
}

export interface TextRange { start: number; end: number }

/**
 * Parts of a Markdown note where dictionary words must not be highlighted:
 * frontmatter, fenced code blocks, inline code, math, Markdown links and images, and URLs.
 * Works on the whole note so a code block that starts above the visible area is still known.
 */
export function findMarkdownExclusions(markdown: string): TextRange[] {
	const ranges: TextRange[] = [];

	// frontmatter: only at the very top
	const fm = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?=\r?\n|$)/.exec(markdown);
	if (fm) ranges.push({ start: 0, end: fm[0].length });

	// fenced code blocks (``` or ~~~), line by line; an unclosed fence runs to the end
	let fence: { char: string; len: number; start: number } | null = null;
	let lineStart = fm ? fm[0].length : 0;
	while (lineStart <= markdown.length) {
		const nl = markdown.indexOf('\n', lineStart);
		const lineEnd = nl === -1 ? markdown.length : nl;
		const line = markdown.slice(lineStart, lineEnd).replace(/\r$/, '');
		if (!fence) {
			const open = /^ {0,3}(`{3,}|~{3,})/.exec(line);
			if (open && open[1] && !(open[1][0] === '`' && line.slice(open[0].length).includes('`'))) {
				fence = { char: open[1][0]!, len: open[1].length, start: lineStart };
			}
		} else {
			const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
			if (close && close[1] && close[1][0] === fence.char && close[1].length >= fence.len) {
				ranges.push({ start: fence.start, end: lineStart + line.length });
				fence = null;
			}
		}
		if (nl === -1) break;
		lineStart = nl + 1;
	}
	if (fence) ranges.push({ start: fence.start, end: markdown.length });

	// inline patterns run on a copy where the blocks above are blanked out (same length)
	const mask = (text: string, found: TextRange[]) => {
		if (found.length === 0) return text;
		const parts: string[] = [];
		let pos = 0;
		for (const r of [...found].sort((x, y) => x.start - y.start)) {
			if (r.start < pos) continue;
			parts.push(text.slice(pos, r.start), ' '.repeat(r.end - r.start));
			pos = r.end;
		}
		parts.push(text.slice(pos));
		return parts.join('');
	};
	const collect = (text: string, regex: RegExp) => {
		const found: TextRange[] = [];
		let m;
		while ((m = regex.exec(text)) !== null) {
			if (m[0].length === 0) { regex.lastIndex++; continue; }
			found.push({ start: m.index, end: m.index + m[0].length });
		}
		return found;
	};

	let masked = mask(markdown, ranges);
	const code = collect(masked, /(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g);
	ranges.push(...code);
	masked = mask(masked, code);
	// math: $$ blocks, then inline $...$ (no space inside the dollars, no digit right after: "$5 or $10" is not math)
	const blockMath = collect(masked, /\$\$[\s\S]*?\$\$/g);
	ranges.push(...blockMath);
	masked = mask(masked, blockMath);
	const inlineMath = collect(masked, /\$(?=[^\s$])(?:[^$\n]*[^\s$])?\$(?!\d)/g);
	ranges.push(...inlineMath);
	masked = mask(masked, inlineMath);
	const links = collect(masked, /!?\[[^\]\n]*\]\([^)\n]*\)|<https?:\/\/[^>\s]+>/g);
	ranges.push(...links);
	masked = mask(masked, links);
	ranges.push(...collect(masked, /\bhttps?:\/\/[^\s<>()[\]`]+/g));

	return ranges.sort((a, b) => a.start - b.start);
}
