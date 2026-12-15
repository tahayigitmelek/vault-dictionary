import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DictionaryMatcher } from "../src/dictionary-match.ts";

describe("DictionaryMatcher Unicode & Word Boundaries", () => {
	it("matches Turkish characters at word boundaries without partial matches", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([
			{ words: ["öğrenme", "çağrı", "ağ", "şeker"], description: "Turkish terms" }
		]);

		const text = "Makine öğrenme süreci, çağrı ve ağ yönetimi ile şeker gibidir. Bağ veya ağaç eşleşmemeli.";
		const matches = matcher.getMatches(text);

		assert.deepEqual(
			matches.map(m => m.word),
			["öğrenme", "çağrı", "ağ", "şeker"]
		);
		for (const m of matches) {
			assert.equal(text.slice(m.start, m.end), m.word);
		}
	});

	it("matches German umlauts and accented characters", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([
			{ words: ["überweisen", "Ärger", "café"], description: "Accented" }
		]);

		const text = "Bitte überweisen Sie den Betrag ohne Ärger im Café. Überweisungen nicht.";
		const matches = matcher.getMatches(text);

		assert.deepEqual(
			matches.map(m => m.word),
			["überweisen", "Ärger", "Café"]
		);
	});

	it("matches Cyrillic words and respects word boundaries", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([
			{ words: ["привет", "слово"], description: "Cyrillic" }
		]);

		const text = "Привет, мир! Это слово важно, но словосочетание — нет.";
		const matches = matcher.getMatches(text);

		assert.deepEqual(
			matches.map(m => m.word),
			["Привет", "слово"]
		);
	});

	it("normalizes NFC/NFD consistently and preserves original text offsets", () => {
		const matcher = new DictionaryMatcher();
		// Dictionary has NFD decomposed word
		const nfdDictWord = "u\u0308berweisen";
		const nfcDictWord = "café";
		matcher.buildRegex([
			{ words: [nfdDictWord], description: "German verb" },
			{ words: [nfcDictWord], description: "Coffee shop" }
		]);

		// Input mixes NFD ("u\u0308berweisen", "Cafe\u0301") and subsequent text
		const input = "Bitte u\u0308berweisen im Cafe\u0301 heute.";
		const matches = matcher.getMatches(input);

		assert.equal(matches.length, 2);
		assert.equal(input.slice(matches[0]!.start, matches[0]!.end), "u\u0308berweisen");
		assert.equal(matches[0]!.word, "u\u0308berweisen");
		assert.equal(input.slice(matches[1]!.start, matches[1]!.end), "Cafe\u0301");
		assert.equal(matches[1]!.word, "Cafe\u0301");
	});

	it("does not split combining marks as word boundaries", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([
			{ words: ["cafe"], description: "No accent" }
		]);

		// "Cafe\u0301" has combining acute accent (\p{M}), so "Cafe" must NOT match inside it
		const input = "Visit Cafe\u0301 or cafe today.";
		const matches = matcher.getMatches(input);

		assert.equal(matches.length, 1);
		assert.equal(matches[0]!.word, "cafe");
	});

	it("prefers longest match first and escapes regex metacharacters", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([
			{ words: ["Spring"], description: "Short" },
			{ words: ["Spring Boot"], description: "Long" },
			{ words: ["C++", "node.js"], description: "Special chars" }
		]);

		const input = "Using Spring Boot, node.js (not nodexjs), and C++.";
		const matches = matcher.getMatches(input);

		assert.deepEqual(
			matches.map(m => ({ word: m.word, desc: m.description })),
			[
				{ word: "Spring Boot", desc: "Long" },
				{ word: "node.js", desc: "Special chars" },
				{ word: "C++", desc: "Special chars" }
			]
		);
	});

	it("skips wikilinks even when NFD characters precede them", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([
			{ words: ["überweisen", "Spring"], description: "Term" }
		]);

		const input = "u\u0308berweisen and [[Spring]] link.";
		const matches = matcher.getMatches(input);

		assert.deepEqual(matches.map(m => m.word), ["u\u0308berweisen"]);
		assert.equal(input.slice(matches[0]!.start, matches[0]!.end), "u\u0308berweisen");
	});

	it("matches Turkish dotted and dotless i in every case", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([
			{ words: ["İstanbul"], description: "City" },
			{ words: ["ışık"], description: "Light" },
			{ words: ["iletişim"], description: "Communication" }
		]);

		const input = "İstanbul, ISTANBUL ve istanbul. Işık, IŞIK, ışık. İLETİŞİM ve İletişim.";
		const matches = matcher.getMatches(input);

		assert.deepEqual(
			matches.map(m => m.word),
			["İstanbul", "ISTANBUL", "istanbul", "Işık", "IŞIK", "ışık", "İLETİŞİM", "İletişim"]
		);
		for (const m of matches) {
			assert.equal(input.slice(m.start, m.end), m.word);
		}
	});

	it("keeps Turkish words that differ only by the dot apart", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([
			{ words: ["kır"], description: "Countryside" }
		]);

		// "kir" (dirt) is a different word from "kır" (countryside)
		const matches = matcher.getMatches("kir değil, kır evi; KIR yolu.");

		assert.deepEqual(matches.map(m => m.word), ["kır", "KIR"]);
	});

	it("still matches English words written in capitals", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([
			{ words: ["api"], description: "Interface" },
			{ words: ["LINK"], description: "Connection" }
		]);

		const matches = matcher.getMatches("The API uses a link, an Api and a Link.");

		assert.deepEqual(matches.map(m => m.word), ["API", "link", "Api", "Link"]);
	});

	it("finds terms separated by a single character and at the very start", () => {
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([{ words: ["API", "ağ"], description: "x" }]);

		const input = "API,API API-ağ (ağ)\nAPI";
		assert.deepEqual(
			matcher.getMatches(input).map(m => [m.start, m.word]),
			[[0, "API"], [4, "API"], [8, "API"], [12, "ağ"], [16, "ağ"], [20, "API"]]
		);
	});

	it("returns the dictionary entry for each match and looks words up", () => {
		const spring = { words: ["Spring", "Spring Boot"], description: "Framework" };
		const city = { words: ["İstanbul"], description: "City" };
		const matcher = new DictionaryMatcher();
		matcher.buildRegex([spring, city]);

		const matches = matcher.getMatches("spring boot in ISTANBUL");
		assert.equal(matches[0]!.entry, spring);
		assert.equal(matches[1]!.entry, city);

		assert.equal(matcher.lookup("SPRING BOOT"), spring);
		assert.equal(matcher.lookup(" istanbul "), city);
		assert.equal(matcher.lookup("Summer"), undefined);
	});
});
