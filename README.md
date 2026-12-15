<div align="center">

![Vault Dictionary Banner](assets/banner.svg)

<br/>

[![Version](https://img.shields.io/badge/version-1.1.0-7c3aed?style=for-the-badge)](manifest.json)
[![Obsidian](https://img.shields.io/badge/Obsidian-1.13.0%2B-8b5cf6?style=for-the-badge&logo=obsidian&logoColor=white)](https://obsidian.md)
[![Platform](https://img.shields.io/badge/Platform-Desktop%20%26%20Mobile-4c3d75?style=for-the-badge)](#installation)
[![License: MIT](https://img.shields.io/badge/License-MIT-3b3154?style=for-the-badge)](LICENSE)

**Automatically highlight defined words across your Obsidian vault and read their Markdown definitions in a compact card, without manual wikilinks.**

</div>

---

## Preview

Defined words are marked as you write. Click one to see its definition, aliases and an edit button. Links, code and math are left alone.

<div align="center">

<img src="assets/screenshot-card-dark.png" alt="A note with dictionary terms underlined and the definition card for Kubernetes open" width="760">

</div>

<table>
<tr>
<td width="62%" align="center"><img src="assets/screenshot-card-light.png" alt="The definition card for Spring Boot in the light theme"><br><sub>Follows your theme, light or dark</sub></td>
<td width="38%" align="center"><img src="assets/screenshot-mobile.png" alt="The definition card on a phone, opened with a tap"><br><sub>On phones and tablets, tap a word</sub></td>
</tr>
</table>

---

## Features

| Feature | Description |
| :--- | :--- |
| **Automatic Highlighting** | Detects dictionary terms across your notes using case-insensitive, whole-word matching (longest match first). Turkish dotted and dotless i are handled correctly: `İstanbul` matches "ISTANBUL" and `ışık` matches "IŞIK", while `kır` and `kir` stay different words. |
| **Live Preview & Reading Mode** | Works seamlessly while editing in **Live Preview** (CodeMirror 6) and viewing in **Reading Mode**. |
| **Definition Cards** | Click any highlighted term to open a compact card with the term, its aliases and the definition rendered as Markdown. The pencil button edits the entry in place. |
| **Multiple Words & Aliases** | Map multiple comma- or newline-separated terms and abbreviations to a single definition. |
| **Smart Exclusions** | Never highlights inside `[[wikilinks]]`, Markdown links, URLs, inline code, code blocks, math or frontmatter, in both Live Preview and Reading Mode. Whole folders or tags can be excluded in Settings. |
| **Quick Add** | Select text (or put the cursor on a word) and run **Add selection to dictionary**, or right-click and choose **Add to dictionary**. If the word is already defined, you edit its entry instead. |
| **Settings** | Native Obsidian settings that fit any screen: appearance, exclusions, and a searchable, scrollable list of entries to add, edit and delete. |
| **Portable JSON Storage** | Stores entries in `.obsidian/vault-dictionary.json`. Edits made outside Obsidian or synced from another device are picked up automatically, and **Refresh dictionary** reloads it on demand. |

---

## How It Works

<div align="center">

![Vault Dictionary Workflow](assets/workflow.svg)

</div>

---

## Usage

### 1. Adding Words
- **From the Editor**: Select a word or phrase (or put the cursor on a word) and run **Add selection to dictionary** from the Command Palette, or right-click and choose **Add to dictionary**. Enter aliases separated by commas and a definition, then select **Add**.
- **From Settings**: Open **Settings → Vault Dictionary** and use the **+** button of the **Entries** list.

> [!TIP]
> Press `Cmd + Enter` (macOS) or `Ctrl + Enter` (Windows/Linux) in the add or edit window to save right away. Assign a hotkey to **Add selection to dictionary** to add words without leaving the keyboard.

### 2. Viewing Definitions
Matching terms are underlined in both **Live Preview** and **Reading Mode**. Click a highlighted term to open its definition card. If you choose **Hover** in Settings, the card opens when the mouse is over a term; on phones and tablets it always opens on tap.

### 3. Editing Entries
- Select the pencil button in a definition card, or right-click a selected term and choose **Edit dictionary entry**.
- In **Settings → Vault Dictionary**, search the **Entries** list and select an entry to edit it, or use its delete button.

<div align="center">

<img src="assets/screenshot-edit.png" alt="The edit window with the words and the Markdown definition of an entry" width="640">

</div>

### 4. External Editing & Refreshing
If you modify `.obsidian/vault-dictionary.json` outside of Obsidian, the plugin picks up the change when you switch back to Obsidian. Changes synced from another device are picked up within 30 seconds. You can also run **Refresh dictionary** from the Command Palette (`Cmd/Ctrl + P`) anytime.

---

## Settings

Open **Settings → Vault Dictionary**. Changes show up in open notes right away.

| Setting | What it does |
| :--- | :--- |
| **Open definitions on** | Open the card with a click, or when the mouse is over a word. Touch screens always use tap. |
| **Highlight style** | Mark words with a dashed underline, a solid underline, a background, or an underline and a background. |
| **Highlight color** | Pick a color for the highlights, or reset it to follow your theme's accent color. |
| **Excluded folders** | Notes in these folders are never highlighted. Separate with commas. |
| **Excluded tags** | Notes with these frontmatter tags are never highlighted. Separate with commas. |
| **Entries** | A searchable, scrollable list of every entry. Add, edit and delete entries here. |

Settings need Obsidian 1.13 or later.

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

Keep the source outside your vault and install dependencies:

```bash
npm install
```

Available scripts:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start `esbuild` in watch mode for local development |
| `npm run build` | Run TypeScript type-checking (`tsc -noEmit -skipLibCheck`) and build production `main.js` |
| `npm test` | Run the unit tests (`node --test`) |
| `npm run lint` | Run ESLint across the codebase |

To have every build copied into a vault, put the path of the vault's `.obsidian/plugins` folder in a `.vault-plugins-dir` file at the project root (it is git-ignored), or set the `OBSIDIAN_PLUGINS_DIR` environment variable. `main.js`, `manifest.json` and `styles.css` are then copied to `<that folder>/vault-dictionary` after each successful build.

---

## License

This project is licensed under the [MIT License](LICENSE).
