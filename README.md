# Tokenizer Studio — AI Tokenizer Viewer, Inspector & Encoder/Decoder for VS Code

[![CI & Build VSIX](https://github.com/mesutpiskin/tokenizer-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/mesutpiskin/tokenizer-studio/actions/workflows/ci.yml)
[![Release VSIX](https://github.com/mesutpiskin/tokenizer-studio/actions/workflows/release.yml/badge.svg)](https://github.com/mesutpiskin/tokenizer-studio/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Tokenizer Studio** is an open-source Visual Studio Code extension for **inspecting, searching, grouping, sorting, analyzing, encoding, and decoding AI & LLM tokenizer files** directly inside your editor — with zero native dependencies and fast performance even on 200k+ token vocabularies (Llama 3, GPT-4o `o200k_base`, Qwen, Gemma, Mistral, BERT).

---

## Key Features

- **Universal Tokenizer Support** — Automatically detects and opens all major LLM & NLP tokenizer formats without external Python runtimes.
- **Instant Search & Filtering** — Search across Token IDs, decoded UTF-8 text, raw representations (`Ġ`, `▁`, `##`, Base64), or UTF-8 hex bytes with **Contains**, **Regex**, **Exact ID**, and **Hex** modes.
- **Smart Grouping** — Group vocabularies by **Category** (Special, Control, Byte/Hex, Whitespace, Number, Punctuation, Subword, ASCII, Multilingual, Emoji), **Token Length**, **Script / Charset** (ASCII, Latin Extended, CJK, Cyrillic, Arabic/RTL, Emoji, Raw Bytes), or **Unigram Score Bucket**.
- **Flexible Sorting** — Sort ascending or descending by Token ID, Decoded Text, Raw Piece, Character Length, Byte Length, Unigram Score, or Category.
- **Interactive Encode / Decode Playground** — Type or paste any text (including code, Turkish/multilingual UTF-8, and emojis) to visualize color-coded token chips, token IDs, byte lengths, and chars/token ratio; or paste token ID arrays (`[15496, 995]`) to decode back to text.
- **Vocabulary Analytics & Export** — View category distributions, script breakdowns, length histograms, and tokenizer metadata, and export any filtered view to **JSON** or **CSV**.

---

## Supported Tokenizer Formats

| Format | Example Files | Models / Ecosystems | Encode / Decode |
| --- | --- | --- | --- |
| **Hugging Face `tokenizer.json`** | `tokenizer.json`, `token.json` | Llama 3, Qwen 2/3, Mistral, DeepSeek, GPT-2, Gemma, BERT, T5 (`BPE`, `Unigram`, `WordPiece`, `WordLevel`) | Full Encode & Decode |
| **Tiktoken & Base64 BPE** | `*.tiktoken`, `tokenizer.model`, `cl100k_base.tiktoken`, `o200k_base.tiktoken` | OpenAI GPT-4 / GPT-4o, Meta Llama 3 / 3.1 / 3.2 / 3.3, Qwen | Full Byte-Pair Rank Encode & Decode |
| **SentencePiece Protobuf** | `tokenizer.model`, `spiece.model`, `sentencepiece.bpe.model`, `*.spm` | Llama 1/2, Mistral, Gemma, T5, XLM-RoBERTa, NLLB | Full Viterbi Unigram Encode & Decode |
| **BPE Vocabulary & Merges** | `vocab.json`, `encoder.json`, `merges.txt`, `*.bpe` | GPT-2, RoBERTa, CLIP, Whisper, BART (auto-discovers sibling `merges.txt`) | Full BPE Encode & Decode |
| **WordPiece Vocabulary** | `vocab.txt` | BERT, DistilBERT, Electra, DeBERTa | Full WordPiece Encode & Decode |
| **Special Tokens & Config** | `added_tokens.json`, `special_tokens_map.json`, `tokenizer_config.json` | Hugging Face Transformers | Inspector & Decode |

---

## How to Use

1. **Click any dedicated tokenizer file** (`*.tiktoken`, `*.spm`, `*.bpe`, `tokenizer.model`, `spiece.model`) in the VS Code Explorer to open it automatically in **Tokenizer Studio**.
2. For JSON/TXT tokenizer files (`tokenizer.json`, `vocab.json`, `vocab.txt`, `merges.txt`, `tokenizer_config.json`):
   - Right-click the file in Explorer → **Tokenizer Studio: Open Tokenizer File**, or
   - Click the **Tokenizer Studio** icon in the editor title bar, or
   - Open the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`) → **Tokenizer Studio: Open Tokenizer File**.

---

## Installation

### From VS Code Marketplace
Search for **Tokenizer Studio** in the VS Code Extensions view (`Cmd+Shift+X` / `Ctrl+Shift+X`) and click **Install**.

### From GitHub Releases (`.vsix`)
1. Download the latest `tokenizer-studio-*.vsix` file from [GitHub Releases](https://github.com/mesutpiskin/tokenizer-studio/releases).
2. In VS Code, open the Extensions view → click `...` (More Actions) → **Install from VSIX...**, or run:
   ```bash
   code --install-extension tokenizer-studio-1.0.0.vsix
   ```

---

## Development

```bash
git clone https://github.com/mesutpiskin/tokenizer-studio.git
cd tokenizer-studio
npm install
npm run typecheck
npm test
npm run vsix
```

Press `F5` in VS Code to launch an Extension Development Host.

---

## Releasing a New Version

Tagging a commit with `v*.*.*` triggers the **Release VSIX** GitHub Actions workflow, which runs typecheck and tests, builds the `.vsix` package, and attaches it to a new GitHub Release automatically:

```bash
git tag v1.0.0
git push origin v1.0.0
```

If you also add a `VSCE_PAT` repository secret, the same workflow can automatically publish the `.vsix` to the Visual Studio Code Marketplace.

---

## License

MIT © [Mesut Piskin](https://github.com/mesutpiskin)
