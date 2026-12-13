import * as fs from "fs";
import * as path from "path";
import { ParsedTokenizer } from "../types";
import { isHfTokenizerJson, parseHfTokenizerJson } from "./hfTokenizer";
import { isSentencePieceProtobuf, parseSentencePieceProtobuf } from "./sentencepiece";
import { isTiktokenBase64, parseTiktokenBase64 } from "./tiktoken";
import {
  isVocabMapJson,
  parseMergesFile,
  parseSpecialTokensOrConfigJson,
  parseVocabJson,
  parseVocabTxt,
} from "./vocabFiles";

export interface ParseFileOptions {
  filePath?: string;
  fileName: string;
}

/**
 * Auto-detects and parses any supported tokenizer file buffer:
 * - SentencePiece binary protobuf (.model / .spm)
 * - Tiktoken / Llama-3 base64 rank files (.tiktoken / tokenizer.model)
 * - Hugging Face tokenizer.json (BPE, Unigram, WordPiece, WordLevel)
 * - vocab.json / encoder.json (+ automatic sibling merges.txt discovery)
 * - vocab.txt (WordPiece / BERT)
 * - merges.txt / *.bpe (BPE merge pairs)
 * - added_tokens.json / special_tokens_map.json / tokenizer_config.json
 */
export function parseTokenizerBuffer(
  rawBuffer: Uint8Array,
  opts: ParseFileOptions
): ParsedTokenizer {
  const fileName = opts.fileName;
  const lower = fileName.toLowerCase();
  const fileSizeBytes = rawBuffer.byteLength;

  // 1. Check binary SentencePiece Protobuf first
  if (isSentencePieceProtobuf(rawBuffer)) {
    return parseSentencePieceProtobuf(rawBuffer, fileName, fileSizeBytes);
  }

  // Decode as UTF-8 text for text/JSON formats
  const text = new TextDecoder("utf-8", { fatal: false }).decode(rawBuffer);
  const trimmed = text.trimStart();

  // 2. Check JSON formats
  if (trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      throw new Error(
        `Failed to parse JSON tokenizer file "${fileName}": ${(err as Error).message}`
      );
    }

    if (isHfTokenizerJson(parsed)) {
      return parseHfTokenizerJson(
        parsed as Record<string, unknown>,
        fileName,
        fileSizeBytes
      );
    }

    if (isVocabMapJson(parsed)) {
      // Look for sibling merges.txt or vocab.bpe when filePath is known
      let companionMergesText: string | undefined;
      let companionFile: string | undefined;
      if (opts.filePath && !lower.includes("added_tokens")) {
        const dir = path.dirname(opts.filePath);
        for (const candidate of ["merges.txt", "vocab.bpe"]) {
          const full = path.join(dir, candidate);
          if (fs.existsSync(full)) {
            try {
              companionMergesText = fs.readFileSync(full, "utf-8");
              companionFile = candidate;
              break;
            } catch {
              // ignore unreadable sibling
            }
          }
        }
      }
      return parseVocabJson(
        parsed,
        fileName,
        fileSizeBytes,
        companionMergesText,
        companionFile
      );
    }

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parseSpecialTokensOrConfigJson(
        parsed as Record<string, unknown>,
        fileName,
        fileSizeBytes
      );
    }
  }

  // 3. Check Tiktoken / Base64 rank format (also covers Llama 3 tokenizer.model!)
  if (isTiktokenBase64(text)) {
    return parseTiktokenBase64(text, fileName, fileSizeBytes);
  }

  // 4. Check BPE merges file (.bpe or merges.txt or starts with #version:)
  if (
    lower.endsWith(".bpe") ||
    lower.includes("merges") ||
    trimmed.startsWith("#version:")
  ) {
    return parseMergesFile(text, fileName, fileSizeBytes);
  }

  // 5. Fallback: Line-indexed vocabulary file (vocab.txt)
  return parseVocabTxt(text, fileName, fileSizeBytes);
}
