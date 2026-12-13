export type TokenizerFormat =
  | "hf-bpe"
  | "hf-unigram"
  | "hf-wordpiece"
  | "hf-wordlevel"
  | "tiktoken-base64"
  | "sentencepiece-protobuf"
  | "vocab-json"
  | "vocab-txt"
  | "merges-bpe"
  | "added-tokens"
  | "tokenizer-config"
  | "special-tokens-map";

export type TokenCategory =
  | "special"
  | "control"
  | "byte"
  | "whitespace"
  | "number"
  | "punctuation"
  | "subword"
  | "ascii"
  | "multilingual"
  | "emoji"
  | "other";

export type ScriptGroup =
  | "Special / Control"
  | "Raw Bytes"
  | "ASCII"
  | "Latin Extended"
  | "CJK"
  | "Cyrillic"
  | "Arabic / RTL"
  | "Emoji / Symbols"
  | "Other Unicode";

export interface TokenEntry {
  /** Numeric token ID (or merge rank for merges.txt) */
  id: number;
  /** Raw token string as stored in the file (e.g., "Ġhello", "▁world", "##ing", "<0x0A>", base64 for tiktoken) */
  raw: string;
  /** Human-readable decoded UTF-8 text (e.g., " hello", " world", "ing") */
  decoded: string;
  /** Raw byte sequence represented as uppercase hex pairs (e.g., "20 68 65 6C 6C 6F") */
  hex: string;
  /** Byte length of the decoded token */
  byteLength: number;
  /** Character length of the decoded token */
  charLength: number;
  /** Optional score (SentencePiece / Unigram log-probability) */
  score?: number;
  /** Classified token category */
  category: TokenCategory;
  /** Detected script / charset group */
  script: ScriptGroup;
  /** Whether this token is a special or control token */
  isSpecial: boolean;
  /** Whether raw bytes contain invalid/partial UTF-8 */
  isPartialUtf8?: boolean;
  /** Optional extra note (e.g. special token role like "bos_token", or merge pair) */
  note?: string;
}

export interface TokenizerMetadata {
  fileName: string;
  fileSizeBytes: number;
  format: TokenizerFormat;
  formatLabel: string;
  modelType: string;
  vocabSize: number;
  specialTokenCount: number;
  byteTokenCount: number;
  mergeCount: number;
  hasScores: boolean;
  supportsEncode: boolean;
  supportsDecode: boolean;
  byteLevel: boolean;
  metaspace: boolean;
  subwordPrefix?: string;
  unkToken?: string;
  bosToken?: string;
  eosToken?: string;
  padToken?: string;
  extraInfo: Record<string, string | number | boolean>;
}

export interface MergeRule {
  rank: number;
  left: string;
  right: string;
}

export interface ParsedTokenizer {
  metadata: TokenizerMetadata;
  tokens: TokenEntry[];
  merges: MergeRule[];
  /** Internal byte map for tiktoken/base64 exact encoding & decoding */
  rawBytesById?: Map<number, Uint8Array>;
  /** Sibling file loaded automatically (e.g. merges.txt alongside vocab.json) */
  companionFile?: string;
}

export interface EncodedTokenChip {
  id: number;
  raw: string;
  decoded: string;
  hex: string;
  byteLength: number;
  category: TokenCategory;
  isSpecial: boolean;
  unknown?: boolean;
}

export interface EncodeResult {
  ids: number[];
  tokens: EncodedTokenChip[];
  charCount: number;
  byteCount: number;
  tokenCount: number;
  charsPerToken: number;
  algorithm: string;
}

export interface DecodeResult {
  text: string;
  tokens: EncodedTokenChip[];
  unknownIds: number[];
  totalBytes: number;
}
