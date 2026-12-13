import { ParsedTokenizer, TokenEntry } from "../types";
import { classifyToken } from "./classifier";

/**
 * Zero-dependency Protobuf wire-format reader for SentencePiece `ModelProto`:
 *
 * message ModelProto {
 *   repeated SentencePiece pieces = 1;
 *   optional TrainerSpec trainer_spec = 2;
 *   optional NormalizerSpec normalizer_spec = 3;
 * }
 * message SentencePiece {
 *   optional string piece = 1;
 *   optional float score = 2;
 *   optional Type type = 3; // NORMAL=1, UNKNOWN=2, CONTROL=3, USER_DEFINED=4, UNUSED=5, BYTE=6
 * }
 */

const textDecoder = new TextDecoder("utf-8", { fatal: false });

class ProtoReader {
  public pos = 0;
  private readonly view: DataView;

  constructor(private readonly buf: Uint8Array, private readonly end: number = buf.length) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  hasMore(): boolean {
    return this.pos < this.end;
  }

  readVarint(): number {
    let result = 0;
    let shift = 0;
    while (this.pos < this.end) {
      const b = this.buf[this.pos++];
      // JS bitwise works up to 32-bit; use arithmetic for safe 53-bit varints
      result += (b & 0x7f) * Math.pow(2, shift);
      if ((b & 0x80) === 0) {
        return result;
      }
      shift += 7;
      if (shift > 56) {
        throw new Error("Protobuf varint overflow");
      }
    }
    throw new Error("Unexpected EOF while reading varint");
  }

  readFloat32(): number {
    if (this.pos + 4 > this.end) {
      throw new Error("Unexpected EOF while reading float32");
    }
    const val = this.view.getFloat32(this.pos, true);
    this.pos += 4;
    return val;
  }

  readBytes(): Uint8Array {
    const len = this.readVarint();
    if (len < 0 || this.pos + len > this.end) {
      throw new Error("Invalid length-delimited protobuf field");
    }
    const slice = this.buf.subarray(this.pos, this.pos + len);
    this.pos += len;
    return slice;
  }

  readString(): string {
    return textDecoder.decode(this.readBytes());
  }

  skipField(wireType: number): void {
    switch (wireType) {
      case 0:
        this.readVarint();
        break;
      case 1:
        this.pos += 8;
        break;
      case 2: {
        const len = this.readVarint();
        this.pos += len;
        break;
      }
      case 5:
        this.pos += 4;
        break;
      default:
        throw new Error(`Unsupported protobuf wire type: ${wireType}`);
    }
    if (this.pos > this.end) {
      throw new Error("Protobuf skip overflow");
    }
  }
}

interface RawPiece {
  piece: string;
  score: number;
  type: number;
}

interface TrainerSpecInfo {
  modelType: number;
  vocabSize?: number;
  unkId?: number;
  bosId?: number;
  eosId?: number;
  padId?: number;
  unkPiece?: string;
  bosPiece?: string;
  eosPiece?: string;
  padPiece?: string;
  byteFallback?: boolean;
}

const SP_MODEL_TYPES: Record<number, string> = {
  1: "UNIGRAM",
  2: "BPE",
  3: "WORD",
  4: "CHAR",
};

const SP_PIECE_TYPES: Record<number, string> = {
  1: "NORMAL",
  2: "UNKNOWN",
  3: "CONTROL",
  4: "USER_DEFINED",
  5: "UNUSED",
  6: "BYTE",
};

function parsePieceMessage(bytes: Uint8Array): RawPiece {
  const reader = new ProtoReader(bytes);
  let piece = "";
  let score = 0;
  let type = 1; // NORMAL

  while (reader.hasMore()) {
    const tag = reader.readVarint();
    const fieldNumber = Math.floor(tag / 8);
    const wireType = tag & 7;

    if (fieldNumber === 1 && wireType === 2) {
      piece = reader.readString();
    } else if (fieldNumber === 2 && wireType === 5) {
      score = reader.readFloat32();
    } else if (fieldNumber === 3 && wireType === 0) {
      type = reader.readVarint();
    } else {
      reader.skipField(wireType);
    }
  }

  return { piece, score, type };
}

function parseTrainerSpec(bytes: Uint8Array): TrainerSpecInfo {
  const reader = new ProtoReader(bytes);
  const info: TrainerSpecInfo = { modelType: 1 };

  while (reader.hasMore()) {
    const tag = reader.readVarint();
    const fieldNumber = Math.floor(tag / 8);
    const wireType = tag & 7;

    if (fieldNumber === 3 && wireType === 0) {
      info.modelType = reader.readVarint();
    } else if (fieldNumber === 4 && wireType === 0) {
      info.vocabSize = reader.readVarint();
    } else if (fieldNumber === 35 && wireType === 0) {
      info.byteFallback = reader.readVarint() !== 0;
    } else if (fieldNumber === 40 && wireType === 0) {
      info.unkId = reader.readVarint();
    } else if (fieldNumber === 41 && wireType === 0) {
      info.bosId = reader.readVarint();
    } else if (fieldNumber === 42 && wireType === 0) {
      info.eosId = reader.readVarint();
    } else if (fieldNumber === 43 && wireType === 0) {
      info.padId = reader.readVarint();
    } else if (fieldNumber === 45 && wireType === 2) {
      info.unkPiece = reader.readString();
    } else if (fieldNumber === 46 && wireType === 2) {
      info.bosPiece = reader.readString();
    } else if (fieldNumber === 47 && wireType === 2) {
      info.eosPiece = reader.readString();
    } else if (fieldNumber === 48 && wireType === 2) {
      info.padPiece = reader.readString();
    } else {
      reader.skipField(wireType);
    }
  }

  return info;
}

/**
 * Heuristic check to verify whether a binary buffer starts with a valid
 * SentencePiece ModelProto (field 1 wireType 2 = 0x0A).
 */
export function isSentencePieceProtobuf(buf: Uint8Array): boolean {
  if (buf.length < 8) return false;
  // Field 1 (pieces), wireType 2 => tag byte 0x0A
  if (buf[0] !== 0x0a) return false;
  try {
    const reader = new ProtoReader(buf, Math.min(buf.length, 4096));
    let piecesSeen = 0;
    while (reader.hasMore() && piecesSeen < 5) {
      const tag = reader.readVarint();
      const fieldNumber = Math.floor(tag / 8);
      const wireType = tag & 7;
      if (fieldNumber === 1 && wireType === 2) {
        const sub = reader.readBytes();
        const piece = parsePieceMessage(sub);
        if (typeof piece.piece !== "string") return false;
        piecesSeen++;
      } else {
        break;
      }
    }
    return piecesSeen >= 1;
  } catch {
    return false;
  }
}

export function parseSentencePieceProtobuf(
  buf: Uint8Array,
  fileName: string,
  fileSizeBytes: number
): ParsedTokenizer {
  const reader = new ProtoReader(buf);
  const rawPieces: RawPiece[] = [];
  let trainerSpec: TrainerSpecInfo = { modelType: 1 };
  let normalizerName = "";

  while (reader.hasMore()) {
    const tag = reader.readVarint();
    const fieldNumber = Math.floor(tag / 8);
    const wireType = tag & 7;

    if (fieldNumber === 1 && wireType === 2) {
      rawPieces.push(parsePieceMessage(reader.readBytes()));
    } else if (fieldNumber === 2 && wireType === 2) {
      trainerSpec = parseTrainerSpec(reader.readBytes());
    } else if (fieldNumber === 3 && wireType === 2) {
      // Extract normalizer name (field 1) if present
      const normReader = new ProtoReader(reader.readBytes());
      while (normReader.hasMore()) {
        const nTag = normReader.readVarint();
        const nField = Math.floor(nTag / 8);
        const nWire = nTag & 7;
        if (nField === 1 && nWire === 2) {
          normalizerName = normReader.readString();
        } else {
          normReader.skipField(nWire);
        }
      }
    } else {
      reader.skipField(wireType);
    }
  }

  const tokens: TokenEntry[] = [];
  let specialCount = 0;
  let byteCount = 0;

  for (let id = 0; id < rawPieces.length; id++) {
    const p = rawPieces[id];
    const isControl = p.type === 3;
    const isUnknown = p.type === 2;
    const isUnused = p.type === 5;
    const isByte = p.type === 6;
    const isUserDefined = p.type === 4;
    const isSpecial = isControl || isUnknown || isUnused || isUserDefined;

    const noteParts: string[] = [];
    if (p.type !== 1) {
      noteParts.push(SP_PIECE_TYPES[p.type] ?? `TYPE_${p.type}`);
    }
    if (trainerSpec.unkId === id) noteParts.push("unk_id");
    if (trainerSpec.bosId === id) noteParts.push("bos_id");
    if (trainerSpec.eosId === id) noteParts.push("eos_id");
    if (trainerSpec.padId === id) noteParts.push("pad_id");

    const entry = classifyToken(id, p.piece, {
      isSpecial,
      isControl,
      isByte,
      metaspace: true,
      score: Math.round(p.score * 1e6) / 1e6,
      note: noteParts.length ? noteParts.join(", ") : undefined,
    });

    if (entry.isSpecial) specialCount++;
    if (entry.category === "byte") byteCount++;
    tokens.push(entry);
  }

  const spModelType = SP_MODEL_TYPES[trainerSpec.modelType] ?? "UNIGRAM";

  const extraInfo: Record<string, string | number | boolean> = {
    sentencepieceModelType: spModelType,
  };
  if (normalizerName) extraInfo.normalizer = normalizerName;
  if (trainerSpec.byteFallback !== undefined) extraInfo.byteFallback = trainerSpec.byteFallback;
  if (trainerSpec.unkId !== undefined) extraInfo.unkId = trainerSpec.unkId;
  if (trainerSpec.bosId !== undefined) extraInfo.bosId = trainerSpec.bosId;
  if (trainerSpec.eosId !== undefined) extraInfo.eosId = trainerSpec.eosId;
  if (trainerSpec.padId !== undefined && trainerSpec.padId < 100000000) {
    extraInfo.padId = trainerSpec.padId;
  }

  return {
    metadata: {
      fileName,
      fileSizeBytes,
      format: "sentencepiece-protobuf",
      formatLabel: "SentencePiece Protobuf",
      modelType: `SentencePiece (${spModelType})`,
      vocabSize: tokens.length,
      specialTokenCount: specialCount,
      byteTokenCount: byteCount,
      mergeCount: 0,
      hasScores: true,
      supportsEncode: true,
      supportsDecode: true,
      byteLevel: false,
      metaspace: true,
      unkToken: trainerSpec.unkPiece ?? (trainerSpec.unkId !== undefined ? rawPieces[trainerSpec.unkId]?.piece : undefined),
      bosToken: trainerSpec.bosPiece ?? (trainerSpec.bosId !== undefined ? rawPieces[trainerSpec.bosId]?.piece : undefined),
      eosToken: trainerSpec.eosPiece ?? (trainerSpec.eosId !== undefined ? rawPieces[trainerSpec.eosId]?.piece : undefined),
      padToken: trainerSpec.padPiece,
      extraInfo,
    },
    tokens,
    merges: [],
  };
}
