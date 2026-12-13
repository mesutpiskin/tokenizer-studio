# Tokenizer Studio

**Tokenizer Studio** is an open-source editor extension for inspecting, searching, grouping, sorting, analyzing, encoding, and decoding NLP and language model vocabulary files.

## Features

- **Multi-Format Parser**: Opens JSON, binary Protobuf, Base64 rank tables, and plain-text vocabulary files without external runtimes.
- **Vocabulary Explorer**: Filter by text, regular expression, exact ID, or UTF-8 hex bytes. Filter by category and Unicode script.
- **Grouping & Sorting**: Group entries by category, character length, script/charset, or unigram score bucket. Sort ascending or descending by ID, decoded text, raw piece, character length, byte length, score, or category.
- **Encode / Decode Playground**: Convert input text into color-coded subword chips and numeric ID arrays, or decode numeric ID arrays back into UTF-8 text.
- **Analytics & Export**: Inspect category, script, and length distributions, view model metadata, and export filtered views to JSON or CSV.

## Supported File Formats

| Format | Typical File Names | Capabilities |
| --- | --- | --- |
| **JSON Tokenizer (BPE, Unigram, WordPiece, WordLevel)** | `tokenizer.json` | Browse, Search, Group, Sort, Encode, Decode |
| **Base64 BPE Rank Tables** | `*.tiktoken`, `tokenizer.model` | Browse, Search, Group, Sort, Encode, Decode |
| **SentencePiece Binary Protobuf** | `tokenizer.model`, `spiece.model`, `*.spm` | Browse, Search, Group, Sort, Viterbi Encode, Decode |
| **BPE Vocabulary & Merges** | `vocab.json`, `encoder.json`, `merges.txt`, `*.bpe` | Browse, Search, Group, Sort, Encode, Decode |
| **WordPiece Vocabulary** | `vocab.txt` | Browse, Search, Group, Sort, Encode, Decode |
| **Special Tokens & Config** | `added_tokens.json`, `special_tokens_map.json`, `tokenizer_config.json` | Browse, Search, Inspect, Decode |

## Usage

- Click any supported vocabulary file in the Explorer to open it in **Tokenizer Studio**.
- Right-click any `.json`, `.model`, `.tiktoken`, `.spm`, `.bpe`, or `.txt` file and choose **Tokenizer Studio: Open Tokenizer File**.
- Use the **Raw File** button in the top-right bar to switch back to the standard text editor at any time.

## Development

```bash
npm install
npm run typecheck
npm test
npm run compile
```

## License

MIT
