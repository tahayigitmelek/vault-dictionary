import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { findConflictingWords, parseDictionaryWords } from "../src/dictionary-match.ts";

describe("Dictionary word lists", () => {
	it("splits words on commas and new lines", () => {
		assert.deepEqual(parseDictionaryWords("Spring, spring boot\nAPI ,, "), ["Spring", "spring boot", "API"]);
	});

	it("treats Turkish capitals as the same word", () => {
		const dictionary = [{ words: ["İstanbul", "ışık"], description: "x" }];
		assert.deepEqual(findConflictingWords(dictionary, ["istanbul", "IŞIK", "kır"]), ["istanbul", "IŞIK"]);
	});

	it("keeps words that differ only by the Turkish dot apart", () => {
		const dictionary = [{ words: ["kır"], description: "x" }];
		assert.deepEqual(findConflictingWords(dictionary, ["kir"]), []);
	});

	it("finds duplicates inside the new list and ignores the entry being edited", () => {
		const entry = { words: ["API"], description: "x" };
		assert.deepEqual(findConflictingWords([entry], ["api", "Api"]), ["api", "Api"]);
		assert.deepEqual(findConflictingWords([entry], ["api"], entry), []);
	});
});
