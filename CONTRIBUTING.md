# Contributing to Tokenizer Studio

Contributions are welcome! Feel free to open an issue or submit a pull request.

## Local Setup

```bash
npm install
npm run typecheck
npm test
npm run compile
```

## Guidelines

- Keep parsers zero-dependency so the extension stays fast and portable.
- Add unit tests in `test/` for any new tokenizer format or codec behavior.
- Run `npm run typecheck && npm test` before opening a pull request.
