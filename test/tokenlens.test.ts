import test from "node:test";
import assert from "node:assert/strict";
import { parseTokenizerBuffer } from "../src/parsers";
import { TokenizerCodec, parseTokenIdInput } from "../src/engine/codec";
import { computeAnalytics, exportTokensToString, queryTokens } from "../src/engine/query";

function encodeVarint(n: number): number[] {
  const out: number[] = [];
  let v = n >>> 0;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return out;
}

function encodeLengthDelimited(fieldNum: number, payload: Uint8Array): Uint8Array {
  const tag = encodeVarint((fieldNum << 3) | 2);
  const len = encodeVarint(payload.length);
  const out = new Uint8Array(tag.length + len.length + payload.length);
  out.set(tag, 0);
  out.set(len, tag.length);
  out.set(payload, tag.length + len.length);
  return out;
}

function buildSentencePieceProto(
  pieces: Array<{ piece: string; score: number; type?: number }>
): Uint8Array {
  const chunks: Uint8Array[] = [];
  const enc = new TextEncoder();

  for (const p of pieces) {
    const pieceBytes = encodeLengthDelimited(1, enc.encode(p.piece));
    const scoreBuf = new Uint8Array(5);
    scoreBuf[0] = (2 << 3) | 5; // field 2, float32
    new DataView(scoreBuf.buffer).setFloat32(1, p.score, true);
    const typeBytes =
      p.type !== undefined
        ? new Uint8Array([(3 << 3) | 0, ...encodeVarint(p.type)])
        : new Uint8Array(0);

    const msg = new Uint8Array(pieceBytes.length + scoreBuf.length + typeBytes.length);
    msg.set(pieceBytes, 0);
    msg.set(scoreBuf, pieceBytes.length);
    msg.set(typeBytes, pieceBytes.length + scoreBuf.length);

    chunks.push(encodeLengthDelimited(1, msg));
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

test("Tiktoken / Base64 tokenizer.model parses and round-trips UTF-8 text (including Turkish & emoji)", () => {
  const entries: Array<[Uint8Array, number]> = [];
  // Add all single bytes 0..255 so any UTF-8 string encodes cleanly
  for (let b = 0; b < 256; b++) {
    entries.push([new Uint8Array([b]), b]);
  }
  // Add multi-byte merged tokens
  const enc = new TextEncoder();
  entries.push([enc.encode("Hello"), 256]);
  entries.push([enc.encode(" world"), 257]);
  entries.push([enc.encode(" Merhaba"), 258]);
  entries.push([enc.encode(" 🚀"), 259]);

  const lines = entries
    .map(([bytes, id]) => `${Buffer.from(bytes).toString("base64")} ${id}`)
    .join("\n");

  const parsed = parseTokenizerBuffer(enc.encode(lines), {
    fileName: "tokenizer.model",
  });

  assert.equal(parsed.metadata.format, "tiktoken-base64");
  assert.equal(parsed.metadata.vocabSize, 260);

  const codec = new TokenizerCodec(parsed);
  const input = "Hello world Merhaba İstanbul 🚀";
  const encoded = codec.encode(input);
  assert.ok(encoded.ids.includes(256));
  assert.ok(encoded.ids.includes(257));
  assert.ok(encoded.ids.includes(258));
  assert.ok(encoded.ids.includes(259));

  const decoded = codec.decode(encoded.ids);
  assert.equal(decoded.text, input);
  assert.equal(decoded.unknownIds.length, 0);
});

test("SentencePiece binary Protobuf .model parses scores/types and runs Viterbi Unigram encode/decode", () => {
  const proto = buildSentencePieceProto([
    { piece: "<unk>", score: 0, type: 2 },
    { piece: "<s>", score: 0, type: 3 },
    { piece: "</s>", score: 0, type: 3 },
    { piece: "▁hello", score: -1.5, type: 1 },
    { piece: "▁world", score: -1.8, type: 1 },
    { piece: "▁", score: -4.0, type: 1 },
    { piece: "h", score: -5.0, type: 1 },
    { piece: "e", score: -5.0, type: 1 },
    { piece: "l", score: -5.0, type: 1 },
    { piece: "o", score: -5.0, type: 1 },
    { piece: "<0x21>", score: -8.0, type: 6 }, // '!'
  ]);

  const parsed = parseTokenizerBuffer(proto, { fileName: "spiece.model" });
  assert.equal(parsed.metadata.format, "sentencepiece-protobuf");
  assert.equal(parsed.metadata.vocabSize, 11);
  assert.equal(parsed.metadata.hasScores, true);
  assert.equal(parsed.tokens[10].category, "byte");
  assert.equal(parsed.tokens[10].decoded, "!");

  const codec = new TokenizerCodec(parsed);
  const enc = codec.encode("<s>hello world!");
  assert.deepEqual(enc.ids, [1, 3, 4, 10]);

  const dec = codec.decode(enc.ids);
  assert.equal(dec.text, "<s> hello world!");
});

test("Hugging Face tokenizer.json (ByteLevel BPE with tuple merges) parses and encodes/decodes", () => {
  const hfJson = {
    version: "1.0",
    added_tokens: [
      { id: 0, content: "<|endoftext|>", special: true },
    ],
    pre_tokenizer: { type: "ByteLevel" },
    decoder: { type: "ByteLevel" },
    model: {
      type: "BPE",
      vocab: {
        "<|endoftext|>": 0,
        h: 1,
        i: 2,
        hi: 3,
        "Ġ": 4,
        "Ġhi": 5,
        "!": 6,
      },
      merges: [
        ["h", "i"],
        ["Ġ", "hi"],
      ],
    },
  };

  const buf = new TextEncoder().encode(JSON.stringify(hfJson));
  const parsed = parseTokenizerBuffer(buf, { fileName: "tokenizer.json" });

  assert.equal(parsed.metadata.format, "hf-bpe");
  assert.equal(parsed.metadata.byteLevel, true);
  assert.equal(parsed.metadata.mergeCount, 2);
  assert.equal(parsed.tokens.find((t) => t.id === 5)?.decoded, " hi");

  const codec = new TokenizerCodec(parsed);
  const enc = codec.encode("hi hi!<|endoftext|>");
  assert.deepEqual(enc.ids, [3, 5, 6, 0]);
  assert.equal(codec.decode(enc.ids).text, "hi hi!<|endoftext|>");
});

test("WordPiece vocab.txt parses, classifies subwords, and encodes/decodes", () => {
  const vocabTxt = ["[PAD]", "[UNK]", "[CLS]", "[SEP]", "play", "##ing", "token", "##s"].join("\n");
  const parsed = parseTokenizerBuffer(new TextEncoder().encode(vocabTxt), {
    fileName: "vocab.txt",
  });

  assert.equal(parsed.metadata.format, "vocab-txt");
  assert.equal(parsed.metadata.subwordPrefix, "##");
  assert.equal(parsed.tokens[5].category, "subword");

  const codec = new TokenizerCodec(parsed);
  const enc = codec.encode("playing tokens");
  assert.deepEqual(enc.ids, [4, 5, 6, 7]);
  assert.equal(codec.decode(enc.ids).text, "playing tokens");
});

test("Query engine supports search, regex, grouping, sorting, analytics, and CSV/JSON export", () => {
  const vocabObj = {
    "<|bos|>": 0,
    "Ġhello": 1,
    "Ġworld": 2,
    "123": 3,
    "ĠMerhaba": 4,
    "🚀": 5,
    "<0xFF>": 6,
  };
  const parsed = parseTokenizerBuffer(
    new TextEncoder().encode(JSON.stringify(vocabObj)),
    { fileName: "vocab.json" }
  );

  // Regex search
  const regexRes = queryTokens(parsed.tokens, {
    search: "^\\s*(hello|world)$",
    searchMode: "regex",
    caseSensitive: false,
    category: "all",
    script: "all",
    sortBy: "id",
    sortDir: "desc",
    groupBy: "none",
    page: 1,
    pageSize: 50,
  });
  assert.equal(regexRes.totalMatched, 2);
  assert.equal(regexRes.items[0].id, 2);

  // Grouping by category
  const grouped = queryTokens(parsed.tokens, {
    search: "",
    searchMode: "contains",
    caseSensitive: false,
    category: "all",
    script: "all",
    sortBy: "id",
    sortDir: "asc",
    groupBy: "category",
    page: 1,
    pageSize: 50,
  });
  assert.ok(grouped.groups && grouped.groups.length >= 4);

  // Analytics & Export
  const analytics = computeAnalytics(parsed.tokens);
  assert.equal(analytics.totalTokens, 7);
  assert.ok(analytics.categories.length >= 4);

  const csv = exportTokensToString(parsed.tokens, "csv");
  assert.ok(csv.startsWith("id,raw,decoded,hex,"));
  assert.equal(parseTokenIdInput("[0, 1, 2]").length, 3);
});
