import { MergeRule, ParsedTokenizer, TokenEntry, TokenizerFormat } from "../types";
import { classifyToken } from "./classifier";

interface HfAddedToken {
  id: number;
  content: string;
  special?: boolean;
  single_word?: boolean;
  lstrip?: boolean;
  rstrip?: boolean;
  normalized?: boolean;
}

interface HfComponent {
  type?: string;
  pretokenizers?: HfComponent[];
  decoders?: HfComponent[];
  normalizers?: HfComponent[];
  replacement?: string;
}

function hasComponentType(comp: HfComponent | null | undefined, target: string): boolean {
  if (!comp || typeof comp !== "object") return false;
  if (comp.type === target) return true;
  if (Array.isArray(comp.pretokenizers)) {
    return comp.pretokenizers.some((c) => hasComponentType(c, target));
  }
  if (Array.isArray(comp.decoders)) {
    return comp.decoders.some((c) => hasComponentType(c, target));
  }
  if (Array.isArray(comp.normalizers)) {
    return comp.normalizers.some((c) => hasComponentType(c, target));
  }
  return false;
}

export function isHfTokenizerJson(obj: unknown): boolean {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const rec = obj as Record<string, unknown>;
  return (
    typeof rec.model === "object" &&
    rec.model !== null &&
    ("vocab" in (rec.model as Record<string, unknown>) ||
      "type" in (rec.model as Record<string, unknown>))
  );
}

export function parseHfTokenizerJson(
  obj: Record<string, unknown>,
  fileName: string,
  fileSizeBytes: number
): ParsedTokenizer {
  const model = (obj.model ?? {}) as Record<string, unknown>;
  const addedTokens = Array.isArray(obj.added_tokens)
    ? (obj.added_tokens as HfAddedToken[])
    : [];

  const preTokenizer = obj.pre_tokenizer as HfComponent | undefined;
  const decoder = obj.decoder as HfComponent | undefined;
  const normalizer = obj.normalizer as HfComponent | undefined;

  let rawModelType = typeof model.type === "string" ? model.type : "";
  if (!rawModelType) {
    if (Array.isArray(model.vocab)) {
      rawModelType = "Unigram";
    } else if (Array.isArray(model.merges)) {
      rawModelType = "BPE";
    } else if (typeof model.continuing_subword_prefix === "string") {
      rawModelType = "WordPiece";
    } else {
      rawModelType = "WordLevel";
    }
  }

  const byteLevel =
    hasComponentType(preTokenizer, "ByteLevel") ||
    hasComponentType(decoder, "ByteLevel");

  const metaspace =
    rawModelType === "Unigram" ||
    hasComponentType(preTokenizer, "Metaspace") ||
    hasComponentType(decoder, "Metaspace");

  const subwordPrefix =
    typeof model.continuing_subword_prefix === "string"
      ? model.continuing_subword_prefix
      : rawModelType === "WordPiece"
      ? "##"
      : undefined;

  const addedById = new Map<number, HfAddedToken>();
  const specialIds = new Set<number>();
  for (const at of addedTokens) {
    if (typeof at.id === "number" && typeof at.content === "string") {
      addedById.set(at.id, at);
      if (at.special) specialIds.add(at.id);
    }
  }

  const tokenMap = new Map<number, TokenEntry>();
  let hasScores = false;

  if (Array.isArray(model.vocab)) {
    // Unigram format: Array<[string, number]>
    hasScores = true;
    const vocabArr = model.vocab as Array<[string, number]>;
    for (let id = 0; id < vocabArr.length; id++) {
      const pair = vocabArr[id];
      if (!Array.isArray(pair) || typeof pair[0] !== "string") continue;
      const piece = pair[0];
      const score = typeof pair[1] === "number" ? Math.round(pair[1] * 1e6) / 1e6 : 0;
      const added = addedById.get(id);
      const entry = classifyToken(id, piece, {
        isSpecial: Boolean(added?.special),
        byteLevel,
        metaspace,
        subwordPrefix,
        score,
        note: added ? (added.special ? "added_special" : "added_token") : undefined,
      });
      tokenMap.set(id, entry);
    }
  } else if (model.vocab && typeof model.vocab === "object") {
    // BPE / WordPiece / WordLevel format: Record<string, number>
    const vocabRec = model.vocab as Record<string, number>;
    for (const [piece, id] of Object.entries(vocabRec)) {
      if (typeof id !== "number") continue;
      const added = addedById.get(id);
      const entry = classifyToken(id, piece, {
        isSpecial: Boolean(added?.special),
        byteLevel,
        metaspace,
        subwordPrefix,
        note: added ? (added.special ? "added_special" : "added_token") : undefined,
      });
      tokenMap.set(id, entry);
    }
  }

  // Ensure all added_tokens are included even if not in model.vocab
  for (const at of addedTokens) {
    if (typeof at.id !== "number" || typeof at.content !== "string") continue;
    if (!tokenMap.has(at.id)) {
      const entry = classifyToken(at.id, at.content, {
        isSpecial: Boolean(at.special),
        byteLevel,
        metaspace,
        subwordPrefix,
        note: at.special ? "added_special" : "added_token",
      });
      tokenMap.set(at.id, entry);
    }
  }

  // Parse BPE merges (both "a b" string and ["a", "b"] tuple formats)
  const merges: MergeRule[] = [];
  if (Array.isArray(model.merges)) {
    const rawMerges = model.merges as Array<string | [string, string]>;
    for (let i = 0; i < rawMerges.length; i++) {
      const item = rawMerges[i];
      if (typeof item === "string") {
        const idx = item.indexOf(" ");
        if (idx > 0) {
          merges.push({
            rank: i,
            left: item.slice(0, idx),
            right: item.slice(idx + 1),
          });
        }
      } else if (Array.isArray(item) && item.length >= 2) {
        merges.push({
          rank: i,
          left: String(item[0]),
          right: String(item[1]),
        });
      }
    }
  }

  const tokens = Array.from(tokenMap.values()).sort((a, b) => a.id - b.id);
  let specialTokenCount = 0;
  let byteTokenCount = 0;
  for (const t of tokens) {
    if (t.isSpecial) specialTokenCount++;
    if (t.category === "byte") byteTokenCount++;
  }

  const formatMap: Record<string, TokenizerFormat> = {
    BPE: "hf-bpe",
    Unigram: "hf-unigram",
    WordPiece: "hf-wordpiece",
    WordLevel: "hf-wordlevel",
  };
  const format: TokenizerFormat = formatMap[rawModelType] ?? "hf-bpe";

  const extraInfo: Record<string, string | number | boolean> = {
    version: typeof obj.version === "string" ? obj.version : "1.0",
    addedTokens: addedTokens.length,
    byteLevel,
    metaspace,
  };
  if (preTokenizer?.type) extraInfo.preTokenizer = preTokenizer.type;
  if (decoder?.type) extraInfo.decoder = decoder.type;
  if (normalizer?.type) extraInfo.normalizer = normalizer.type;
  if (typeof model.unk_token === "string") extraInfo.unkToken = model.unk_token;

  return {
    metadata: {
      fileName,
      fileSizeBytes,
      format,
      formatLabel: `Hugging Face (${rawModelType})`,
      modelType: rawModelType,
      vocabSize: tokens.length,
      specialTokenCount,
      byteTokenCount,
      mergeCount: merges.length,
      hasScores,
      supportsEncode: true,
      supportsDecode: true,
      byteLevel,
      metaspace,
      subwordPrefix,
      unkToken: typeof model.unk_token === "string" ? model.unk_token : undefined,
      extraInfo,
    },
    tokens,
    merges,
  };
}
