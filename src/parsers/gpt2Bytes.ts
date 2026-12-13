/**
 * Exact GPT-2 / RoBERTa / Llama-3 HF ByteLevel BPE byte-to-unicode mapping.
 * Printable ASCII and Latin-1 characters map to themselves; non-printable bytes
 * map to U+0100..U+0143 (e.g. 0x20 space -> 'Ġ' U+0120, 0x0A newline -> 'Ċ' U+010A).
 */

const BYTE_TO_UNICODE = new Map<number, string>();
const UNICODE_TO_BYTE = new Map<string, number>();

(function initTables() {
  const bs: number[] = [];
  for (let b = 33; b <= 126; b++) bs.push(b); // '!'..'~'
  for (let b = 161; b <= 172; b++) bs.push(b); // '¡'..'¬'
  for (let b = 174; b <= 255; b++) bs.push(b); // '®'..'ÿ'

  const cs: number[] = [...bs];
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) {
      bs.push(b);
      cs.push(256 + n);
      n++;
    }
  }

  for (let i = 0; i < bs.length; i++) {
    const ch = String.fromCodePoint(cs[i]);
    BYTE_TO_UNICODE.set(bs[i], ch);
    UNICODE_TO_BYTE.set(ch, bs[i]);
  }
})();

export function byteToGpt2Char(byte: number): string {
  return BYTE_TO_UNICODE.get(byte & 0xff) ?? "";
}

export function gpt2CharToByte(ch: string): number | undefined {
  return UNICODE_TO_BYTE.get(ch);
}

export function bytesToGpt2String(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += BYTE_TO_UNICODE.get(bytes[i]) ?? "";
  }
  return out;
}

export function gpt2StringToBytes(str: string): Uint8Array | null {
  const bytes: number[] = [];
  for (const ch of str) {
    const b = UNICODE_TO_BYTE.get(ch);
    if (b === undefined) {
      return null;
    }
    bytes.push(b);
  }
  return new Uint8Array(bytes);
}

const utf8DecoderStrict = new TextDecoder("utf-8", { fatal: true });
const utf8DecoderLoose = new TextDecoder("utf-8", { fatal: false });
const utf8Encoder = new TextEncoder();

export function decodeUtf8Bytes(bytes: Uint8Array): { text: string; isPartialUtf8: boolean } {
  try {
    return { text: utf8DecoderStrict.decode(bytes), isPartialUtf8: false };
  } catch {
    return { text: utf8DecoderLoose.decode(bytes), isPartialUtf8: true };
  }
}

export function encodeUtf8(text: string): Uint8Array {
  return utf8Encoder.encode(text);
}

export function bytesToHex(bytes: Uint8Array): string {
  const parts: string[] = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    parts[i] = bytes[i].toString(16).toUpperCase().padStart(2, "0");
  }
  return parts.join(" ");
}
