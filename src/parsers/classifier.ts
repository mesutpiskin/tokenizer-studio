import { ScriptGroup, TokenCategory, TokenEntry } from "../types";
import { bytesToHex, decodeUtf8Bytes, encodeUtf8, gpt2StringToBytes } from "./gpt2Bytes";

const SPECIAL_REGEX =
  /^(<\|[^|]+?\|>|\[[A-Z0-9_:/-]{2,32}\]|<\/?[a-zA-Z0-9_:-]{1,32}>|<extra_id_\d+>|<unused\d+>|<pad>|<unk>|<s>|<\/s>|<mask>|<cls>|<sep>)$/;

const BYTE_TOKEN_REGEX = /^<0x([0-9A-Fa-f]{2})>$/;
const WHITESPACE_ONLY_REGEX = /^[\s\u00A0\u2000-\u200B\uFEFF]+$/;
const NUMBER_ONLY_REGEX = /^[\s▁]?[+-]?\d+([.,:_]\d+)*$/;
const PUNCTUATION_ONLY_REGEX = /^[\p{P}\p{S}]+$/u;
const ASCII_WORD_REGEX = /^[\x20-\x7E]+$/;
const EMOJI_REGEX = /\p{Extended_Pictographic}/u;
const CJK_REGEX = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/;
const CYRILLIC_REGEX = /[\u0400-\u04FF]/;
const ARABIC_RTL_REGEX = /[\u0590-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const LATIN_EXT_REGEX = /[\u00C0-\u024F\u1E00-\u1EFF]/;

export interface ClassifyOptions {
  isSpecial?: boolean;
  isControl?: boolean;
  isByte?: boolean;
  byteLevel?: boolean;
  metaspace?: boolean;
  subwordPrefix?: string;
  rawBytes?: Uint8Array;
  score?: number;
  note?: string;
}

export function detectScript(
  decoded: string,
  isSpecial: boolean,
  isByte: boolean,
  isPartialUtf8: boolean
): ScriptGroup {
  if (isSpecial) return "Special / Control";
  if (isByte || isPartialUtf8) return "Raw Bytes";
  if (decoded.length === 0) return "Special / Control";
  if (EMOJI_REGEX.test(decoded)) return "Emoji / Symbols";
  if (CJK_REGEX.test(decoded)) return "CJK";
  if (CYRILLIC_REGEX.test(decoded)) return "Cyrillic";
  if (ARABIC_RTL_REGEX.test(decoded)) return "Arabic / RTL";
  if (LATIN_EXT_REGEX.test(decoded)) return "Latin Extended";
  if (ASCII_WORD_REGEX.test(decoded) || WHITESPACE_ONLY_REGEX.test(decoded)) return "ASCII";
  return "Other Unicode";
}

export function classifyToken(
  id: number,
  raw: string,
  opts: ClassifyOptions = {}
): TokenEntry {
  const byteMatch = BYTE_TOKEN_REGEX.exec(raw);
  let bytes: Uint8Array;
  let decoded: string;
  let isPartialUtf8 = false;
  let isByte = Boolean(opts.isByte || byteMatch);

  if (opts.rawBytes) {
    bytes = opts.rawBytes;
    const res = decodeUtf8Bytes(bytes);
    decoded = res.text;
    isPartialUtf8 = res.isPartialUtf8;
  } else if (byteMatch) {
    const b = parseInt(byteMatch[1], 16);
    bytes = new Uint8Array([b]);
    const res = decodeUtf8Bytes(bytes);
    decoded = res.text;
    isPartialUtf8 = res.isPartialUtf8;
    isByte = true;
  } else if (opts.byteLevel && !opts.isSpecial && !SPECIAL_REGEX.test(raw)) {
    const maybeBytes = gpt2StringToBytes(raw);
    if (maybeBytes) {
      bytes = maybeBytes;
      const res = decodeUtf8Bytes(bytes);
      decoded = res.text;
      isPartialUtf8 = res.isPartialUtf8;
    } else {
      decoded = raw;
      bytes = encodeUtf8(decoded);
    }
  } else if (opts.metaspace && !opts.isSpecial && !SPECIAL_REGEX.test(raw)) {
    decoded = raw.replace(/\u2581/g, " ");
    bytes = encodeUtf8(decoded);
  } else if (opts.subwordPrefix && raw.startsWith(opts.subwordPrefix) && !opts.isSpecial) {
    decoded = raw.slice(opts.subwordPrefix.length);
    bytes = encodeUtf8(decoded);
  } else {
    decoded = raw;
    bytes = encodeUtf8(decoded);
  }

  const isSpecial = Boolean(!isByte && (opts.isSpecial || SPECIAL_REGEX.test(raw)));
  const isControl = Boolean(
    opts.isControl ||
      (!isSpecial &&
        decoded.length > 0 &&
        /^[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+$/.test(decoded))
  );

  let category: TokenCategory;
  if (isSpecial) {
    category = "special";
  } else if (isByte || isPartialUtf8) {
    category = "byte";
  } else if (isControl) {
    category = "control";
  } else if (WHITESPACE_ONLY_REGEX.test(decoded)) {
    category = "whitespace";
  } else if (EMOJI_REGEX.test(decoded)) {
    category = "emoji";
  } else if (NUMBER_ONLY_REGEX.test(decoded)) {
    category = "number";
  } else if (PUNCTUATION_ONLY_REGEX.test(decoded.trim()) && decoded.trim().length > 0) {
    category = "punctuation";
  } else if (
    (opts.subwordPrefix && raw.startsWith(opts.subwordPrefix)) ||
    (opts.metaspace && !raw.startsWith("\u2581") && /^[a-zA-Z]+$/.test(raw)) ||
    (opts.byteLevel && !raw.startsWith("Ġ") && !raw.startsWith("Ċ") && /^[a-z]+$/.test(raw) && raw.length <= 4)
  ) {
    category = "subword";
  } else if (ASCII_WORD_REGEX.test(decoded)) {
    category = "ascii";
  } else if (decoded.length > 0) {
    category = "multilingual";
  } else {
    category = "other";
  }

  const script = detectScript(decoded, isSpecial || isControl, isByte, isPartialUtf8);

  return {
    id,
    raw,
    decoded,
    hex: bytesToHex(bytes),
    byteLength: bytes.length,
    charLength: [...decoded].length,
    score: opts.score,
    category,
    script,
    isSpecial: isSpecial || isControl,
    isPartialUtf8: isPartialUtf8 || undefined,
    note: opts.note,
  };
}
