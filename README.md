<div align="center">

![Vault Dictionary Banner](assets/banner.svg)

<br/>

[![Version](https://img.shields.io/badge/version-1.0.5-7c3aed?style=for-the-badge)](manifest.json)
[![Obsidian](https://img.shields.io/badge/Obsidian-1.13.0%2B-8b5cf6?style=for-the-badge&logo=obsidian&logoColor=white)](https://obsidian.md)
[![Platform](https://img.shields.io/badge/Platform-Desktop%20%26%20Mobile-4c3d75?style=for-the-badge)](#installation)
[![License: MIT](https://img.shields.io/badge/License-MIT-3b3154?style=for-the-badge)](LICENSE)

**Automatically highlight defined words across your Obsidian vault and view Markdown-rendered definitions in an interactive tooltip—without manual wikilinks.**

</div>

---

## Preview

<div align="center">

![Vault Dictionary Note Preview and Tooltip](assets/preview-tooltip.svg)

</div>

---

## Features

| Feature | Description |
| :--- | :--- |
| **Automatic Highlighting** | Detects dictionary terms across your notes using case-insensitive, whole-word matching (longest match first). |
| **Live Preview & Reading Mode** | Works seamlessly while editing in **Live Preview** (CodeMirror 6) and viewing in **Reading Mode**. |
| **Markdown Tooltips** | Click any highlighted term to open a floating tooltip rendered with full Obsidian Markdown support. |
| **Multiple Words & Aliases** | Map multiple comma- or newline-separated terms and abbreviations to a single definition. |
| **Smart Exclusions** | Automatically skips `[[wikilinks]]` (plus `<code>` and `<a>` elements in Reading Mode) to keep your links and code clean. |
| **Quick Add Context Menu** | Select text in the editor, right-click, and choose **Add to dictionary** to define terms on the spot. |
| **Settings Dashboard** | View entry counts, search words and definitions in real time, edit inline, and delete entries alphabetically. |
| **Portable JSON Storage** | Stores entries in `.obsidian/vault-dictionary.json` with automatic reload on external edits and manual refresh via Command Palette. |

---

## How It Works

<div align="center">

![Vault Dictionary Workflow](assets/workflow.svg)

</div>

---

## Usage

### 1. Adding Words
- **From the Editor**: Select any word or phrase, right-click, and choose **Add to dictionary**. Enter one or more aliases (separated by commas or new lines) and a definition, then click **Save**.
- **From Settings**: Open **Settings → Vault Dictionary**, fill in **Words / aliases** and **Definition** under **Quick add**, and click **Add entry**.

> [!TIP]
> Press `Cmd + Enter` (macOS) or `Ctrl + Enter` (Windows/Linux) inside the **Quick Add** modal or Settings form to save an entry immediately.

### 2. Viewing Definitions
Matching terms are underlined with a subtle dashed accent border in both **Live Preview** and **Reading Mode**. Click any highlighted term to view its Markdown-formatted definition tooltip.

### 3. Managing & Searching Entries
In **Settings → Vault Dictionary**, you can:
- Browse all entries sorted alphabetically.
- Filter entries in real time by word or definition using the search bar.
- Edit words/aliases or definitions inline (changes save automatically when you leave the field).
- Delete entries with the trash button.

### 4. External Editing & Refreshing
If you modify `.obsidian/vault-dictionary.json` outside of Obsidian, the plugin detects the change and refreshes automatically. You can also run **Refresh dictionary** from the Command Palette (`Cmd/Ctrl + P`) anytime.

---

## Dictionary File Format

Your dictionary is saved in `<vault>/.obsidian/vault-dictionary.json` as a JSON array:

```json
[
  {
    "words": ["Spring", "Spring Boot"],
    "description": "An open-source **Java** framework used to build production-grade applications and microservices."
  },
  {
    "words": ["API", "Application Programming Interface"],
    "description": "A set of protocols and tools for building software and enabling communication between systems."
  }
]
```

---

## Installation

### From Obsidian Community Plugins
1. Open **Settings → Community plugins** in Obsidian.
2. Disable **Restricted mode** if prompted, then click **Browse**.
3. Search for **Vault Dictionary**, click **Install**, and enable the plugin.

### Manual Installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the latest release.
2. Create a `vault-dictionary` folder inside `<your-vault>/.obsidian/plugins/`.
3. Copy the downloaded files into that folder.
4. Reload Obsidian and enable **Vault Dictionary** under **Settings → Community plugins**.

---

## Development

Clone the repository into `<your-vault>/.obsidian/plugins/vault-dictionary` and install dependencies:

```bash
npm install
```

Available scripts:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start `esbuild` in watch mode for local development |
| `npm run build` | Run TypeScript type-checking (`tsc -noEmit -skipLibCheck`) and build production `main.js` |
| `npm run lint` | Run ESLint across the codebase |

---

## License

This project is licensed under the [MIT License](LICENSE).
