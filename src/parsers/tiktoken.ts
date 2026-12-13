import { ParsedTokenizer, TokenEntry } from "../types";
import { classifyToken } from "./classifier";

const BASE64_RANK_LINE = /^([A-Za-z0-9+/]+={0,2})[ \t]+(\d+)$/;

/**
 * Checks whether a text buffer looks like a Tiktoken / Llama-3 base64 rank file:
 * `<base64_bytes> <integer_rank>` on non-empty lines.
 */
export function isTiktokenBase64(text: string): boolean {
  const lines = text.split(/\r?\n/);
  let checked = 0;
  let matched = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    checked++;
    if (BASE64_RANK_LINE.test(line)) {
      matched++;
    }
    if (checked >= 20) break;
  }
  return checked > 0 && matched / checked >= 0.85;
}

export function parseTiktokenBase64(
  text: string,
  fileName: string,
  fileSizeBytes: number
): ParsedTokenizer {
  const lines = text.split(/\r?\n/);
  const tokens: TokenEntry[] = [];
  const rawBytesById = new Map<number, Uint8Array>();

  let specialCount = 0;
  let byteCount = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = BASE64_RANK_LINE.exec(line);
    if (!match) continue;

    const b64 = match[1];
    const id = parseInt(match[2], 10);
    const buf = Buffer.from(b64, "base64");
    const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);

    rawBytesById.set(id, bytes);

    const entry = classifyToken(id, b64, {
      rawBytes: bytes,
    });
    if (entry.isSpecial) specialCount++;
    if (entry.category === "byte") byteCount++;
    tokens.push(entry);
  }

  tokens.sort((a, b) => a.id - b.id);

  return {
    metadata: {
      fileName,
      fileSizeBytes,
      format: "tiktoken-base64",
      formatLabel: "Tiktoken / Base64 BPE",
      modelType: "BPE (Rank-Based Byte-Level)",
      vocabSize: tokens.length,
      specialTokenCount: specialCount,
      byteTokenCount: byteCount,
      mergeCount: 0,
      hasScores: false,
      supportsEncode: true,
      supportsDecode: true,
      byteLevel: true,
      metaspace: false,
      extraInfo: {
        encoding: "Base64 Byte-Pair Ranks",
      },
    },
    tokens,
    merges: [],
    rawBytesById,
  };
}
