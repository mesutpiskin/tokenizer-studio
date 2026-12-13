import {
  DecodeResult,
  EncodedTokenChip,
  EncodeResult,
  ParsedTokenizer,
  TokenEntry,
} from "../types";
import {
  bytesToGpt2String,
  bytesToHex,
  decodeUtf8Bytes,
  encodeUtf8,
  gpt2StringToBytes,
} from "../parsers/gpt2Bytes";

const BYTE_TOKEN_RE = /^<0x([0-9A-Fa-f]{2})>$/;
const PRETOKENIZE_RE =
  /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;

export class TokenizerCodec {
  private readonly byId = new Map<number, TokenEntry>();
  private readonly byRaw = new Map<string, TokenEntry>();
  private readonly mergeRank = new Map<string, number>();
  private readonly specialTokens: TokenEntry[] = [];
  private readonly byteFallbackByByte = new Map<number, TokenEntry>();
  private readonly tiktokenRankByHex = new Map<string, number>();
  private readonly maxPieceLen: number;
  private readonly unkEntry?: TokenEntry;

  constructor(private readonly parsed: ParsedTokenizer) {
    let maxLen = 1;
    for (const t of parsed.tokens) {
      this.byId.set(t.id, t);
      if (!this.byRaw.has(t.raw)) {
        this.byRaw.set(t.raw, t);
      }
      if (t.isSpecial && t.raw.length > 0) {
        this.specialTokens.push(t);
      }
      const bm = BYTE_TOKEN_RE.exec(t.raw);
      if (bm) {
        this.byteFallbackByByte.set(parseInt(bm[1], 16), t);
      }
      if (t.raw.length > maxLen && t.raw.length <= 64) {
        maxLen = t.raw.length;
      }
    }
    this.maxPieceLen = maxLen;

    // Sort special tokens longest-first for greedy matching
    this.specialTokens.sort((a, b) => b.raw.length - a.raw.length);

    for (const m of parsed.merges) {
      this.mergeRank.set(`${m.left}\u0000${m.right}`, m.rank);
    }

    if (parsed.rawBytesById) {
      for (const [id, bytes] of parsed.rawBytesById.entries()) {
        this.tiktokenRankByHex.set(bytesToHex(bytes), id);
      }
    }

    if (parsed.metadata.unkToken) {
      this.unkEntry = this.byRaw.get(parsed.metadata.unkToken);
    }
    if (!this.unkEntry) {
      this.unkEntry =
        this.byRaw.get("<unk>") ??
        this.byRaw.get("[UNK]") ??
        this.byRaw.get("<|unk|>");
    }
  }

  public encode(text: string): EncodeResult {
    const meta = this.parsed.metadata;
    const rawBytes = encodeUtf8(text);

    if (!text) {
      return {
        ids: [],
        tokens: [],
        charCount: 0,
        byteCount: 0,
        tokenCount: 0,
        charsPerToken: 0,
        algorithm: meta.modelType,
      };
    }

    let ids: number[];
    let algorithm = meta.modelType;

    if (meta.format === "tiktoken-base64") {
      ids = this.encodeWithSpecials(text, (seg) => this.encodeTiktokenSegment(seg));
      algorithm = "Tiktoken Byte-Pair Rank Merge";
    } else if (
      meta.format === "sentencepiece-protobuf" ||
      meta.format === "hf-unigram"
    ) {
      ids = this.encodeWithSpecials(text, (seg) => this.encodeUnigramViterbi(seg));
      algorithm = "Unigram Viterbi DP";
    } else if (meta.format === "hf-wordpiece" || meta.subwordPrefix) {
      ids = this.encodeWithSpecials(text, (seg) =>
        this.encodeWordPiece(seg, meta.subwordPrefix ?? "##")
      );
      algorithm = "WordPiece Greedy Longest-Match";
    } else if (this.parsed.merges.length > 0) {
      ids = this.encodeWithSpecials(text, (seg) => this.encodeBpeSegment(seg));
      algorithm = meta.byteLevel ? "Byte-Level BPE" : "BPE";
    } else {
      ids = this.encodeWithSpecials(text, (seg) => this.encodeGreedyVocab(seg));
      algorithm = "Greedy Longest-Match Vocab";
    }

    const tokens = ids.map((id) => this.toChip(id));
    const charCount = [...text].length;

    return {
      ids,
      tokens,
      charCount,
      byteCount: rawBytes.length,
      tokenCount: ids.length,
      charsPerToken: ids.length > 0 ? Math.round((charCount / ids.length) * 100) / 100 : 0,
      algorithm,
    };
  }

  public decode(ids: number[]): DecodeResult {
    const meta = this.parsed.metadata;
    const chips: EncodedTokenChip[] = [];
    const unknownIds: number[] = [];

    const textParts: string[] = [];
    let pendingBytes: number[] = [];
    let totalBytes = 0;

    const flushPendingBytes = () => {
      if (pendingBytes.length === 0) return;
      const arr = new Uint8Array(pendingBytes);
      textParts.push(decodeUtf8Bytes(arr).text);
      pendingBytes = [];
    };

    for (const id of ids) {
      const entry = this.byId.get(id);
      if (!entry) {
        flushPendingBytes();
        unknownIds.push(id);
        chips.push({
          id,
          raw: `<UNKNOWN:${id}>`,
          decoded: ``,
          hex: "",
          byteLength: 0,
          category: "other",
          isSpecial: false,
          unknown: true,
        });
        textParts.push(``);
        continue;
      }

      chips.push(this.toChip(id));
      totalBytes += entry.byteLength;

      // For tiktoken, raw bytes are exact
      if (meta.format === "tiktoken-base64" && this.parsed.rawBytesById?.has(id)) {
        const b = this.parsed.rawBytesById.get(id)!;
        for (let i = 0; i < b.length; i++) pendingBytes.push(b[i]);
        continue;
      }

      // For <0xXX> byte fallback tokens
      const bm = BYTE_TOKEN_RE.exec(entry.raw);
      if (bm) {
        pendingBytes.push(parseInt(bm[1], 16));
        continue;
      }

      // For ByteLevel BPE tokens
      if (meta.byteLevel && !entry.isSpecial) {
        const b = gpt2StringToBytes(entry.raw);
        if (b) {
          for (let i = 0; i < b.length; i++) pendingBytes.push(b[i]);
          continue;
        }
      }

      flushPendingBytes();

      if (meta.subwordPrefix) {
        if (entry.raw.startsWith(meta.subwordPrefix)) {
          textParts.push(entry.raw.slice(meta.subwordPrefix.length));
        } else {
          if (textParts.length > 0 && !entry.isSpecial && !/^[,.;:!?)\]}]$/.test(entry.decoded)) {
            textParts.push(" " + entry.decoded);
          } else {
            textParts.push(entry.decoded);
          }
        }
      } else {
        textParts.push(entry.decoded);
      }
    }

    flushPendingBytes();

    return {
      text: textParts.join(""),
      tokens: chips,
      unknownIds,
      totalBytes,
    };
  }

  private toChip(id: number): EncodedTokenChip {
    const entry = this.byId.get(id);
    if (!entry) {
      return {
        id,
        raw: `<UNKNOWN:${id}>`,
        decoded: "",
        hex: "",
        byteLength: 0,
        category: "other",
        isSpecial: false,
        unknown: true,
      };
    }
    return {
      id: entry.id,
      raw: entry.raw,
      decoded: entry.decoded,
      hex: entry.hex,
      byteLength: entry.byteLength,
      category: entry.category,
      isSpecial: entry.isSpecial,
    };
  }

  private encodeWithSpecials(
    text: string,
    encodeNormal: (segment: string) => number[]
  ): number[] {
    if (this.specialTokens.length === 0) {
      return encodeNormal(text);
    }

    const result: number[] = [];
    let pos = 0;
    let buf = "";

    while (pos < text.length) {
      let matchedSpecial: TokenEntry | undefined;
      for (const st of this.specialTokens) {
        if (text.startsWith(st.raw, pos)) {
          matchedSpecial = st;
          break;
        }
      }

      if (matchedSpecial) {
        if (buf.length > 0) {
          result.push(...encodeNormal(buf));
          buf = "";
        }
        result.push(matchedSpecial.id);
        pos += matchedSpecial.raw.length;
      } else {
        buf += text[pos++];
      }
    }

    if (buf.length > 0) {
      result.push(...encodeNormal(buf));
    }
    return result;
  }

  /**
   * Exact Tiktoken byte-pair rank merge algorithm:
   * Start from single UTF-8 bytes and repeatedly merge the adjacent pair
   * whose combined bytes have the smallest rank in the table.
   */
  private encodeTiktokenSegment(segment: string): number[] {
    const chunks = segment.match(PRETOKENIZE_RE) ?? [segment];
    const ids: number[] = [];

    for (const chunk of chunks) {
      const bytes = encodeUtf8(chunk);
      const fullHex = bytesToHex(bytes);
      const directId = this.tiktokenRankByHex.get(fullHex);
      if (directId !== undefined) {
        ids.push(directId);
        continue;
      }

      // Represent parts as hex-string slices
      let parts: string[] = Array.from(bytes, (b) =>
        b.toString(16).toUpperCase().padStart(2, "0")
      );

      while (parts.length > 1) {
        let bestRank = Infinity;
        let bestIdx = -1;

        for (let i = 0; i < parts.length - 1; i++) {
          const mergedHex = `${parts[i]} ${parts[i + 1]}`;
          const rank = this.tiktokenRankByHex.get(mergedHex);
          if (rank !== undefined && rank < bestRank) {
            bestRank = rank;
            bestIdx = i;
          }
        }

        if (bestIdx === -1) break;
        parts.splice(bestIdx, 2, `${parts[bestIdx]} ${parts[bestIdx + 1]}`);
      }

      for (const p of parts) {
        const id = this.tiktokenRankByHex.get(p);
        if (id !== undefined) {
          ids.push(id);
        } else if (this.unkEntry) {
          ids.push(this.unkEntry.id);
        }
      }
    }

    return ids;
  }

  private encodeBpeSegment(segment: string): number[] {
    const meta = this.parsed.metadata;
    const ids: number[] = [];

    if (meta.byteLevel) {
      const chunks = segment.match(PRETOKENIZE_RE) ?? [segment];
      for (const chunk of chunks) {
        const gpt2Str = bytesToGpt2String(encodeUtf8(chunk));
        const bpeTokens = this.applyBpeMerges(Array.from(gpt2Str));
        for (const tok of bpeTokens) {
          const entry = this.byRaw.get(tok);
          if (entry) {
            ids.push(entry.id);
          } else {
            this.pushFallbackBytes(tok, ids);
          }
        }
      }
      return ids;
    }

    const prepared = meta.metaspace
      ? (segment.startsWith(" ") ? "" : "\u2581") + segment.replace(/ /g, "\u2581")
      : segment;

    const bpeTokens = this.applyBpeMerges(Array.from(prepared));
    for (const tok of bpeTokens) {
      const entry = this.byRaw.get(tok);
      if (entry) {
        ids.push(entry.id);
      } else {
        this.pushFallbackBytes(tok, ids);
      }
    }
    return ids;
  }

  private applyBpeMerges(symbols: string[]): string[] {
    if (symbols.length <= 1) return symbols;
    let word = [...symbols];

    while (word.length > 1) {
      let bestRank = Infinity;
      let bestPairLeft = "";
      let bestPairRight = "";

      for (let i = 0; i < word.length - 1; i++) {
        const rank = this.mergeRank.get(`${word[i]}\u0000${word[i + 1]}`);
        if (rank !== undefined && rank < bestRank) {
          bestRank = rank;
          bestPairLeft = word[i];
          bestPairRight = word[i + 1];
        }
      }

      if (bestRank === Infinity) break;

      const next: string[] = [];
      let i = 0;
      while (i < word.length) {
        if (i < word.length - 1 && word[i] === bestPairLeft && word[i + 1] === bestPairRight) {
          next.push(bestPairLeft + bestPairRight);
          i += 2;
        } else {
          next.push(word[i]);
          i += 1;
        }
      }
      word = next;
    }

    return word;
  }

  /**
   * Viterbi dynamic programming for SentencePiece / Unigram models using token log-prob scores.
   */
  private encodeUnigramViterbi(segment: string): number[] {
    const normalized =
      (segment.startsWith(" ") ? "" : "\u2581") + segment.replace(/ /g, "\u2581");
    const chars = Array.from(normalized);
    const n = chars.length;

    const bestScore = new Float64Array(n + 1).fill(-Infinity);
    const bestPrev = new Int32Array(n + 1).fill(-1);
    const bestTokenId = new Int32Array(n + 1).fill(-1);
    bestScore[0] = 0;

    for (let i = 0; i < n; i++) {
      if (bestScore[i] === -Infinity) continue;
      let matchedAny = false;
      const limit = Math.min(n, i + this.maxPieceLen);
      let sub = "";

      for (let j = i; j < limit; j++) {
        sub += chars[j];
        const entry = this.byRaw.get(sub);
        if (entry && !entry.isSpecial) {
          matchedAny = true;
          const pieceScore = entry.score !== undefined ? entry.score : -10;
          const candidate = bestScore[i] + pieceScore;
          if (candidate > bestScore[j + 1]) {
            bestScore[j + 1] = candidate;
            bestPrev[j + 1] = i;
            bestTokenId[j + 1] = entry.id;
          }
        }
      }

      if (!matchedAny) {
        // Fallback penalty for single character
        const candidate = bestScore[i] - 50;
        if (candidate > bestScore[i + 1]) {
          bestScore[i + 1] = candidate;
          bestPrev[i + 1] = i;
          bestTokenId[i + 1] = -2; // sentinel for byte/unk fallback
        }
      }
    }

    // Backtrack
    const rev: Array<{ id: number; start: number; end: number }> = [];
    let cur = n;
    while (cur > 0 && bestPrev[cur] >= 0) {
      rev.push({ id: bestTokenId[cur], start: bestPrev[cur], end: cur });
      cur = bestPrev[cur];
    }
    rev.reverse();

    const ids: number[] = [];
    for (const step of rev) {
      if (step.id >= 0) {
        ids.push(step.id);
      } else {
        const piece = chars.slice(step.start, step.end).join("").replace(/\u2581/g, " ");
        this.pushFallbackBytes(piece, ids);
      }
    }
    return ids;
  }

  private encodeWordPiece(segment: string, prefix: string): number[] {
    const words = segment.match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? [];
    const ids: number[] = [];

    for (const rawWord of words) {
      const word = this.byRaw.has(rawWord)
        ? rawWord
        : this.byRaw.has(rawWord.toLowerCase())
        ? rawWord.toLowerCase()
        : rawWord;

      const subIds: number[] = [];
      let start = 0;
      let failed = false;

      while (start < word.length) {
        let end = word.length;
        let found: TokenEntry | undefined;

        while (start < end) {
          const slice = (start > 0 ? prefix : "") + word.slice(start, end);
          const candidate =
            this.byRaw.get(slice) ?? this.byRaw.get(slice.toLowerCase());
          if (candidate) {
            found = candidate;
            break;
          }
          end--;
        }

        if (!found) {
          failed = true;
          break;
        }
        subIds.push(found.id);
        start = end;
      }

      if (failed) {
        if (this.unkEntry) ids.push(this.unkEntry.id);
      } else {
        ids.push(...subIds);
      }
    }

    return ids;
  }

  private encodeGreedyVocab(segment: string): number[] {
    const meta = this.parsed.metadata;
    const prepared = meta.byteLevel
      ? bytesToGpt2String(encodeUtf8(segment))
      : meta.metaspace
      ? (segment.startsWith(" ") ? "" : "\u2581") + segment.replace(/ /g, "\u2581")
      : segment;

    const chars = Array.from(prepared);
    const ids: number[] = [];
    let i = 0;

    while (i < chars.length) {
      let found: TokenEntry | undefined;
      let foundLen = 0;
      const limit = Math.min(chars.length, i + this.maxPieceLen);

      for (let end = limit; end > i; end--) {
        const sub = chars.slice(i, end).join("");
        const candidate = this.byRaw.get(sub);
        if (candidate) {
          found = candidate;
          foundLen = end - i;
          break;
        }
      }

      if (found) {
        ids.push(found.id);
        i += foundLen;
      } else {
        this.pushFallbackBytes(chars[i], ids);
        i += 1;
      }
    }

    return ids;
  }

  private pushFallbackBytes(str: string, out: number[]): void {
    const bytes = encodeUtf8(str);
    let pushedAny = false;
    if (this.byteFallbackByByte.size > 0) {
      for (const b of bytes) {
        const entry = this.byteFallbackByByte.get(b);
        if (entry) {
          out.push(entry.id);
          pushedAny = true;
        }
      }
    }
    if (!pushedAny && this.unkEntry) {
      out.push(this.unkEntry.id);
    }
  }
}

/**
 * Parses flexible user input for token IDs:
 * `[15496, 995]`, `15496, 995`, `15496 995`, newline-separated, etc.
 */
export function parseTokenIdInput(input: string): number[] {
  const matches = input.match(/-?\d+/g);
  if (!matches) return [];
  return matches.map((s) => parseInt(s, 10)).filter((n) => !Number.isNaN(n) && n >= 0);
}
