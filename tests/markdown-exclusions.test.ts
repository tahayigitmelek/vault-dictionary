import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DictionaryMatcher, findMarkdownExclusions } from "../src/dictionary-match.ts";

const words = (md: string, terms: string[] = ["API", "Spring"]) => {
	const matcher = new DictionaryMatcher();
	matcher.buildRegex([{ words: terms, description: "x" }]);
	return matcher.getMatches(md, findMarkdownExclusions(md)).map(m => md.slice(m.start, m.end));
};

describe("Markdown exclusions (Live Preview)", () => {
	it("skips inline code but not the text around it", () => {
		assert.deepEqual(words("Call the `API` then the API. ``Spring `x` here``"), ["API"]);
	});

	it("skips fenced code blocks, with backticks or tildes", () => {
		const md = "API before\n```js\nconst API = 1; // Spring\n```\nSpring after\n~~~\nAPI\n~~~\n";
		assert.deepEqual(words(md), ["API", "Spring"]);
	});

	it("skips an unclosed code block until the end of the note", () => {
		assert.deepEqual(words("Spring\n```\nAPI\nSpring"), ["Spring"]);
	});

	it("skips markdown links and images, URL and text", () => {
		const md = "See [the API docs](https://x.y/API) and ![Spring](spring.png), then API.";
		assert.deepEqual(words(md), ["API"]);
	});

	it("skips bare and angle-bracket URLs", () => {
		const md = "Open https://example.com/API?x=Spring or <https://a.b/API>. Spring!";
		assert.deepEqual(words(md), ["Spring"]);
	});

	it("skips frontmatter at the top of the note only", () => {
		const md = "---\ntags: [API]\ntitle: Spring\n---\nAPI text\n\n---\nSpring\n---\n";
		assert.deepEqual(words(md), ["API", "Spring"]);
	});

	it("skips inline and block math, but not prices", () => {
		const md = "Spring $API_x$ and\n$$\nSpring + API\n$$\nCosts $5 or $10 for the API.";
		assert.deepEqual(words(md), ["Spring", "API"]);
	});

	it("returns ranges inside the text, in order", () => {
		const md = "a `b` c\n```\nd\n```";
		const ranges = findMarkdownExclusions(md);
		assert.deepEqual(ranges.map(r => md.slice(r.start, r.end)), ["`b`", "```\nd\n```"]);
	});
});
