import { MergeRule, ParsedTokenizer, TokenEntry } from "../types";
import { classifyToken } from "./classifier";

export function parseMergesText(text: string): MergeRule[] {
  const lines = text.split(/\r?\n/);
  const merges: MergeRule[] = [];
  let rank = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#version")) continue;
    const spaceIdx = line.indexOf(" ");
    if (spaceIdx <= 0) continue;
    const left = line.slice(0, spaceIdx);
    const right = line.slice(spaceIdx + 1);
    if (!right) continue;
    merges.push({ rank: rank++, left, right });
  }
  return merges;
}

export function isVocabMapJson(obj: unknown): obj is Record<string, number> {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const entries = Object.entries(obj as Record<string, unknown>);
  if (entries.length === 0) return false;
  let numericCount = 0;
  const sampleSize = Math.min(entries.length, 50);
  for (let i = 0; i < sampleSize; i++) {
    if (typeof entries[i][1] === "number" && Number.isInteger(entries[i][1])) {
      numericCount++;
    }
  }
  return numericCount / sampleSize >= 0.9;
}

export function parseVocabJson(
  vocabObj: Record<string, number>,
  fileName: string,
  fileSizeBytes: number,
  companionMergesText?: string,
  companionFile?: string
): ParsedTokenizer {
  const entries = Object.entries(vocabObj);

  // Detect GPT-2 ByteLevel vs SentencePiece Metaspace vs WordPiece
  let gpt2Markers = 0;
  let spMarkers = 0;
  let wpMarkers = 0;
  const sampleLimit = Math.min(entries.length, 2000);
  for (let i = 0; i < sampleLimit; i++) {
    const tok = entries[i][0];
    if (tok.includes("Ġ") || tok.includes("Ċ")) gpt2Markers++;
    if (tok.includes("▁")) spMarkers++;
    if (tok.startsWith("##")) wpMarkers++;
  }

  const byteLevel = gpt2Markers >= 2;
  const metaspace = !byteLevel && spMarkers >= 2;
  const subwordPrefix = !byteLevel && !metaspace && wpMarkers >= 1 ? "##" : undefined;

  const isAddedFile = fileName.toLowerCase().includes("added_tokens");
  const tokens: TokenEntry[] = [];
  let specialCount = 0;
  let byteCount = 0;

  for (const [piece, id] of entries) {
    if (typeof id !== "number") continue;
    const entry = classifyToken(id, piece, {
      isSpecial: isAddedFile,
      byteLevel,
      metaspace,
      subwordPrefix,
      note: isAddedFile ? "added_token" : undefined,
    });
    if (entry.isSpecial) specialCount++;
    if (entry.category === "byte") byteCount++;
    tokens.push(entry);
  }

  tokens.sort((a, b) => a.id - b.id);

  const merges = companionMergesText ? parseMergesText(companionMergesText) : [];

  return {
    metadata: {
      fileName,
      fileSizeBytes,
      format: isAddedFile ? "added-tokens" : "vocab-json",
      formatLabel: isAddedFile ? "Added Tokens JSON" : "Vocabulary JSON (BPE / Word)",
      modelType: merges.length > 0 ? "BPE (vocab.json + merges.txt)" : byteLevel ? "Byte-Level BPE Vocab" : "Vocabulary Map",
      vocabSize: tokens.length,
      specialTokenCount: specialCount,
      byteTokenCount: byteCount,
      mergeCount: merges.length,
      hasScores: false,
      supportsEncode: true,
      supportsDecode: true,
      byteLevel,
      metaspace,
      subwordPrefix,
      extraInfo: {
        byteLevel,
        metaspace,
        ...(companionFile ? { companionMerges: companionFile } : {}),
      },
    },
    tokens,
    merges,
    companionFile,
  };
}

export function parseVocabTxt(
  text: string,
  fileName: string,
  fileSizeBytes: number
): ParsedTokenizer {
  const lines = text.split(/\r?\n/);
  // Trim trailing empty line caused by final newline
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  let wpMarkers = 0;
  let spMarkers = 0;
  const sampleLimit = Math.min(lines.length, 2000);
  for (let i = 0; i < sampleLimit; i++) {
    if (lines[i].startsWith("##")) wpMarkers++;
    if (lines[i].includes("▁")) spMarkers++;
  }

  const subwordPrefix = wpMarkers >= 1 ? "##" : undefined;
  const metaspace = !subwordPrefix && spMarkers >= 2;

  const tokens: TokenEntry[] = [];
  let specialCount = 0;
  let byteCount = 0;

  for (let id = 0; id < lines.length; id++) {
    const piece = lines[id];
    const entry = classifyToken(id, piece, {
      metaspace,
      subwordPrefix,
    });
    if (entry.isSpecial) specialCount++;
    if (entry.category === "byte") byteCount++;
    tokens.push(entry);
  }

  return {
    metadata: {
      fileName,
      fileSizeBytes,
      format: "vocab-txt",
      formatLabel: subwordPrefix ? "WordPiece (vocab.txt)" : "Line Vocabulary (vocab.txt)",
      modelType: subwordPrefix ? "WordPiece" : "Line-Indexed Vocabulary",
      vocabSize: tokens.length,
      specialTokenCount: specialCount,
      byteTokenCount: byteCount,
      mergeCount: 0,
      hasScores: false,
      supportsEncode: true,
      supportsDecode: true,
      byteLevel: false,
      metaspace,
      subwordPrefix,
      unkToken: tokens.find((t) => t.raw === "[UNK]" || t.raw === "<unk>")?.raw,
      extraInfo: {
        subwordPrefix: subwordPrefix ?? "none",
      },
    },
    tokens,
    merges: [],
  };
}

export function parseMergesFile(
  text: string,
  fileName: string,
  fileSizeBytes: number
): ParsedTokenizer {
  const merges = parseMergesText(text);
  let gpt2Markers = 0;
  for (let i = 0; i < Math.min(merges.length, 1000); i++) {
    if (merges[i].left.includes("Ġ") || merges[i].right.includes("Ġ")) gpt2Markers++;
  }
  const byteLevel = gpt2Markers >= 3;

  const tokens: TokenEntry[] = merges.map((m) =>
    classifyToken(m.rank, `${m.left}${m.right}`, {
      byteLevel,
      note: `${m.left} + ${m.right}`,
    })
  );

  return {
    metadata: {
      fileName,
      fileSizeBytes,
      format: "merges-bpe",
      formatLabel: "BPE Merge Rules (merges.txt / .bpe)",
      modelType: "BPE Merges",
      vocabSize: tokens.length,
      specialTokenCount: 0,
      byteTokenCount: 0,
      mergeCount: merges.length,
      hasScores: false,
      supportsEncode: false,
      supportsDecode: false,
      byteLevel,
      metaspace: false,
      extraInfo: {
        totalMergeRules: merges.length,
      },
    },
    tokens,
    merges,
  };
}

export function parseSpecialTokensOrConfigJson(
  obj: Record<string, unknown>,
  fileName: string,
  fileSizeBytes: number
): ParsedTokenizer {
  const isConfig =
    fileName.toLowerCase().includes("config") ||
    "added_tokens_decoder" in obj ||
    "tokenizer_class" in obj;

  const tokens: TokenEntry[] = [];
  const seenIds = new Set<number>();
  let syntheticId = 0;

  // Extract added_tokens_decoder if present (HF tokenizer_config.json)
  if (obj.added_tokens_decoder && typeof obj.added_tokens_decoder === "object") {
    const decoderMap = obj.added_tokens_decoder as Record<
      string,
      { content?: string; special?: boolean }
    >;
    for (const [idStr, info] of Object.entries(decoderMap)) {
      const id = parseInt(idStr, 10);
      if (Number.isNaN(id) || !info || typeof info.content !== "string") continue;
      seenIds.add(id);
      tokens.push(
        classifyToken(id, info.content, {
          isSpecial: info.special !== false,
          note: info.special === false ? "added_token" : "special_token",
        })
      );
    }
  }

  // Extract role-based special tokens (bos_token, eos_token, etc.)
  const roleKeys = [
    "bos_token",
    "eos_token",
    "unk_token",
    "pad_token",
    "cls_token",
    "sep_token",
    "mask_token",
  ];

  const extractTokenString = (val: unknown): string | null => {
    if (typeof val === "string") return val;
    if (val && typeof val === "object" && typeof (val as Record<string, unknown>).content === "string") {
      return (val as Record<string, unknown>).content as string;
    }
    return null;
  };

  for (const key of roleKeys) {
    const str = extractTokenString(obj[key]);
    if (!str) continue;
    const existing = tokens.find((t) => t.raw === str);
    if (existing) {
      existing.note = existing.note ? `${existing.note}, ${key}` : key;
    } else {
      while (seenIds.has(syntheticId)) syntheticId++;
      seenIds.add(syntheticId);
      tokens.push(
        classifyToken(syntheticId++, str, {
          isSpecial: true,
          note: key,
        })
      );
    }
  }

  if (Array.isArray(obj.additional_special_tokens)) {
    for (const item of obj.additional_special_tokens) {
      const str = extractTokenString(item);
      if (!str) continue;
      if (!tokens.some((t) => t.raw === str)) {
        while (seenIds.has(syntheticId)) syntheticId++;
        seenIds.add(syntheticId);
        tokens.push(
          classifyToken(syntheticId++, str, {
            isSpecial: true,
            note: "additional_special_token",
          })
        );
      }
    }
  }

  tokens.sort((a, b) => a.id - b.id);

  const extraInfo: Record<string, string | number | boolean> = {};
  if (typeof obj.tokenizer_class === "string") extraInfo.tokenizerClass = obj.tokenizer_class;
  if (typeof obj.model_max_length === "number") extraInfo.modelMaxLength = obj.model_max_length;
  if (typeof obj.clean_up_tokenization_spaces === "boolean") {
    extraInfo.cleanUpSpaces = obj.clean_up_tokenization_spaces;
  }

  return {
    metadata: {
      fileName,
      fileSizeBytes,
      format: isConfig ? "tokenizer-config" : "special-tokens-map",
      formatLabel: isConfig ? "Tokenizer Config JSON" : "Special Tokens Map JSON",
      modelType: typeof obj.tokenizer_class === "string" ? obj.tokenizer_class : "Special Tokens",
      vocabSize: tokens.length,
      specialTokenCount: tokens.length,
      byteTokenCount: 0,
      mergeCount: 0,
      hasScores: false,
      supportsEncode: false,
      supportsDecode: tokens.length > 0,
      byteLevel: false,
      metaspace: false,
      bosToken: extractTokenString(obj.bos_token) ?? undefined,
      eosToken: extractTokenString(obj.eos_token) ?? undefined,
      unkToken: extractTokenString(obj.unk_token) ?? undefined,
      padToken: extractTokenString(obj.pad_token) ?? undefined,
      extraInfo,
    },
    tokens,
    merges: [],
  };
}
