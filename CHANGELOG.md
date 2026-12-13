# Changelog

## 1.0.0 — 2026-12-13

- Initial open-source release of **Tokenizer Studio — AI Tokenizer Viewer, Inspector & Encoder/Decoder**.
- Added zero-dependency parsers for Hugging Face `tokenizer.json` (BPE, Unigram, WordPiece, WordLevel), Tiktoken / Llama 3 Base64 `tokenizer.model` & `*.tiktoken`, SentencePiece binary Protobuf (`tokenizer.model`, `spiece.model`, `*.spm`), `vocab.json` + `merges.txt`, `vocab.txt`, `added_tokens.json`, `special_tokens_map.json`, and `tokenizer_config.json`.
- Added Vocabulary Explorer with search (Contains, Regex, Exact ID, Hex), category & script filters, multi-field grouping, sorting, pagination, and JSON/CSV export.
- Added interactive Encode / Decode Playground with live color-coded token chips, UTF-8 multi-byte reconstruction, and token metrics.
- Added Analytics & Metadata view with category, script, and length distributions.
- Added GitHub Actions CI & Release workflows to build and attach `.vsix` packages automatically.
