import { App, TFile, normalizePath, parseFrontMatterTags } from "obsidian";
import { DictionaryPluginSettings, normalizeTag } from "./settings";

export function isFileExcluded(
	app: App,
	filePath: string | null | undefined,
	settings: DictionaryPluginSettings
): boolean {
	if (!filePath) return false;

	const normalizedFilePath = normalizePath(filePath);
	const lowerFilePath = normalizedFilePath.toLowerCase();

	if (settings.excludedFolders.length > 0) {
		const isInExcludedFolder = settings.excludedFolders.some((folder) => {
			const cleanFolder = normalizePath(folder).replace(/\/+$/, '').toLowerCase();
			if (!cleanFolder) return false;
			return lowerFilePath === cleanFolder || lowerFilePath.startsWith(`${cleanFolder}/`);
		});
		if (isInExcludedFolder) return true;
	}

	if (settings.excludedTags.length > 0) {
		const abstractFile = app.vault.getAbstractFileByPath(normalizedFilePath);
		if (abstractFile instanceof TFile) {
			const cache = app.metadataCache.getFileCache(abstractFile);
			const frontmatterTags = parseFrontMatterTags(cache?.frontmatter);
			if (frontmatterTags && frontmatterTags.length > 0) {
				const excludedSet = new Set(settings.excludedTags.map(normalizeTag));
				const hasExcludedTag = frontmatterTags.some((tag) => excludedSet.has(normalizeTag(tag)));
				if (hasExcludedTag) return true;
			}
		}
	}

	return false;
}
