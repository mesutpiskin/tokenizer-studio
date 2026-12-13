import { ScriptGroup, TokenCategory, TokenEntry } from "../types";

export type SortField =
  | "id"
  | "decoded"
  | "raw"
  | "charLength"
  | "byteLength"
  | "score"
  | "category";

export type SortDir = "asc" | "desc";
export type GroupByField = "none" | "category" | "length" | "script" | "score";
export type SearchMode = "contains" | "regex" | "exact-id" | "hex";

export interface TokenQueryParams {
  search: string;
  searchMode: SearchMode;
  caseSensitive: boolean;
  category: "all" | TokenCategory;
  script: "all" | ScriptGroup;
  sortBy: SortField;
  sortDir: SortDir;
  groupBy: GroupByField;
  selectedGroup?: string;
  page: number;
  pageSize: number;
}

export interface GroupSummary {
  key: string;
  label: string;
  count: number;
  percentage: number;
  sampleTokens: TokenEntry[];
}

export interface TokenQueryResult {
  totalMatched: number;
  page: number;
  pageSize: number;
  totalPages: number;
  items: TokenEntry[];
  groups?: GroupSummary[];
  regexError?: string;
}

export interface DistributionBucket {
  key: string;
  label: string;
  count: number;
  percentage: number;
}

export interface TokenizerAnalytics {
  totalTokens: number;
  avgCharLength: number;
  avgByteLength: number;
  maxCharLength: number;
  maxByteLength: number;
  scoreStats?: { min: number; max: number; avg: number };
  categories: DistributionBucket[];
  scripts: DistributionBucket[];
  lengthHistogram: DistributionBucket[];
}

export const CATEGORY_LABELS: Record<TokenCategory, string> = {
  special: "Special",
  control: "Control",
  byte: "Byte / Hex",
  whitespace: "Whitespace",
  number: "Number",
  punctuation: "Punctuation",
  subword: "Subword",
  ascii: "ASCII / Latin",
  multilingual: "Multilingual",
  emoji: "Emoji / Pictograph",
  other: "Other",
};

function getLengthBucket(charLength: number): string {
  if (charLength === 0) return "0 chars";
  if (charLength === 1) return "1 char";
  if (charLength <= 3) return "2–3 chars";
  if (charLength <= 6) return "4–6 chars";
  if (charLength <= 10) return "7–10 chars";
  return "11+ chars";
}

function getScoreBucket(score?: number): string {
  if (score === undefined) return "No Score";
  if (score >= 0) return "≥ 0.0 (Special / Top)";
  if (score >= -4) return "-4.0 to 0.0 (Very Frequent)";
  if (score >= -8) return "-8.0 to -4.0 (Frequent)";
  if (score >= -12) return "-12.0 to -8.0 (Medium)";
  return "< -12.0 (Rare)";
}

export function getGroupKey(token: TokenEntry, groupBy: GroupByField): string {
  switch (groupBy) {
    case "category":
      return token.category;
    case "length":
      return getLengthBucket(token.charLength);
    case "script":
      return token.script;
    case "score":
      return getScoreBucket(token.score);
    default:
      return "all";
  }
}

export function getGroupLabel(key: string, groupBy: GroupByField): string {
  if (groupBy === "category") {
    return CATEGORY_LABELS[key as TokenCategory] ?? key;
  }
  return key;
}

export function filterAndSortTokens(
  tokens: TokenEntry[],
  params: Omit<TokenQueryParams, "page" | "pageSize">
): { matched: TokenEntry[]; regexError?: string } {
  let regex: RegExp | null = null;
  const search = params.search.trim();

  if (search && params.searchMode === "regex") {
    try {
      regex = new RegExp(search, params.caseSensitive ? "" : "i");
    } catch (err) {
      return { matched: [], regexError: (err as Error).message };
    }
  }

  const exactId =
    search && params.searchMode === "exact-id" ? parseInt(search, 10) : NaN;
  const searchNorm = params.caseSensitive ? search : search.toLowerCase();
  const hexNorm = search.replace(/\s+/g, "").toUpperCase();

  const filtered: TokenEntry[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];

    if (params.category !== "all" && t.category !== params.category) continue;
    if (params.script !== "all" && t.script !== params.script) continue;

    if (search) {
      if (params.searchMode === "exact-id") {
        if (t.id !== exactId) continue;
      } else if (params.searchMode === "hex") {
        if (!t.hex.replace(/\s+/g, "").includes(hexNorm)) continue;
      } else if (params.searchMode === "regex" && regex) {
        if (!regex.test(t.decoded) && !regex.test(t.raw)) continue;
      } else {
        // contains mode: match ID, decoded text, raw text, or note
        const idMatch = String(t.id).includes(searchNorm);
        const dec = params.caseSensitive ? t.decoded : t.decoded.toLowerCase();
        const raw = params.caseSensitive ? t.raw : t.raw.toLowerCase();
        const note = t.note
          ? params.caseSensitive
            ? t.note
            : t.note.toLowerCase()
          : "";
        if (
          !idMatch &&
          !dec.includes(searchNorm) &&
          !raw.includes(searchNorm) &&
          !note.includes(searchNorm)
        ) {
          continue;
        }
      }
    }

    filtered.push(t);
  }

  const dir = params.sortDir === "asc" ? 1 : -1;
  filtered.sort((a, b) => {
    let cmp = 0;
    switch (params.sortBy) {
      case "id":
        cmp = a.id - b.id;
        break;
      case "decoded":
        cmp = a.decoded.localeCompare(b.decoded);
        break;
      case "raw":
        cmp = a.raw.localeCompare(b.raw);
        break;
      case "charLength":
        cmp = a.charLength - b.charLength;
        break;
      case "byteLength":
        cmp = a.byteLength - b.byteLength;
        break;
      case "score":
        cmp = (a.score ?? -Infinity) - (b.score ?? -Infinity);
        break;
      case "category":
        cmp = a.category.localeCompare(b.category);
        break;
    }
    return cmp !== 0 ? cmp * dir : a.id - b.id;
  });

  return { matched: filtered };
}

export function queryTokens(
  tokens: TokenEntry[],
  params: TokenQueryParams
): TokenQueryResult {
  const { matched, regexError } = filterAndSortTokens(tokens, params);
  if (regexError) {
    return {
      totalMatched: 0,
      page: 1,
      pageSize: params.pageSize,
      totalPages: 1,
      items: [],
      regexError,
    };
  }

  let groups: GroupSummary[] | undefined;
  let activeItems = matched;

  if (params.groupBy !== "none") {
    const map = new Map<string, TokenEntry[]>();
    for (const t of matched) {
      const key = getGroupKey(t, params.groupBy);
      let bucket = map.get(key);
      if (!bucket) {
        bucket = [];
        map.set(key, bucket);
      }
      bucket.push(t);
    }

    const total = matched.length || 1;
    groups = Array.from(map.entries())
      .map(([key, list]) => ({
        key,
        label: getGroupLabel(key, params.groupBy),
        count: list.length,
        percentage: Math.round((list.length / total) * 1000) / 10,
        sampleTokens: list.slice(0, 6),
      }))
      .sort((a, b) => b.count - a.count);

    if (params.selectedGroup && map.has(params.selectedGroup)) {
      activeItems = map.get(params.selectedGroup)!;
    }
  }

  const pageSize = Math.max(10, Math.min(1000, params.pageSize || 100));
  const totalPages = Math.max(1, Math.ceil(activeItems.length / pageSize));
  const page = Math.max(1, Math.min(totalPages, params.page || 1));
  const start = (page - 1) * pageSize;
  const items = activeItems.slice(start, start + pageSize);

  return {
    totalMatched: activeItems.length,
    page,
    pageSize,
    totalPages,
    items,
    groups,
  };
}

export function computeAnalytics(tokens: TokenEntry[]): TokenizerAnalytics {
  const total = tokens.length;
  if (total === 0) {
    return {
      totalTokens: 0,
      avgCharLength: 0,
      avgByteLength: 0,
      maxCharLength: 0,
      maxByteLength: 0,
      categories: [],
      scripts: [],
      lengthHistogram: [],
    };
  }

  let sumChars = 0;
  let sumBytes = 0;
  let maxCharLength = 0;
  let maxByteLength = 0;
  let scoreCount = 0;
  let scoreSum = 0;
  let scoreMin = Infinity;
  let scoreMax = -Infinity;

  const catCounts = new Map<TokenCategory, number>();
  const scriptCounts = new Map<ScriptGroup, number>();
  const lenCounts = new Map<string, number>();

  for (const t of tokens) {
    sumChars += t.charLength;
    sumBytes += t.byteLength;
    if (t.charLength > maxCharLength) maxCharLength = t.charLength;
    if (t.byteLength > maxByteLength) maxByteLength = t.byteLength;

    catCounts.set(t.category, (catCounts.get(t.category) ?? 0) + 1);
    scriptCounts.set(t.script, (scriptCounts.get(t.script) ?? 0) + 1);

    const lb = getLengthBucket(t.charLength);
    lenCounts.set(lb, (lenCounts.get(lb) ?? 0) + 1);

    if (t.score !== undefined) {
      scoreCount++;
      scoreSum += t.score;
      if (t.score < scoreMin) scoreMin = t.score;
      if (t.score > scoreMax) scoreMax = t.score;
    }
  }

  const toBuckets = (
    entries: Array<[string, number]>,
    labelFn?: (k: string) => string
  ): DistributionBucket[] =>
    entries
      .map(([key, count]) => ({
        key,
        label: labelFn ? labelFn(key) : key,
        count,
        percentage: Math.round((count / total) * 1000) / 10,
      }))
      .sort((a, b) => b.count - a.count);

  const lengthOrder = [
    "0 chars",
    "1 char",
    "2–3 chars",
    "4–6 chars",
    "7–10 chars",
    "11+ chars",
  ];
  const lengthHistogram: DistributionBucket[] = lengthOrder
    .filter((k) => lenCounts.has(k))
    .map((key) => {
      const count = lenCounts.get(key) ?? 0;
      return {
        key,
        label: key,
        count,
        percentage: Math.round((count / total) * 1000) / 10,
      };
    });

  return {
    totalTokens: total,
    avgCharLength: Math.round((sumChars / total) * 100) / 100,
    avgByteLength: Math.round((sumBytes / total) * 100) / 100,
    maxCharLength,
    maxByteLength,
    scoreStats:
      scoreCount > 0
        ? {
            min: Math.round(scoreMin * 1000) / 1000,
            max: Math.round(scoreMax * 1000) / 1000,
            avg: Math.round((scoreSum / scoreCount) * 1000) / 1000,
          }
        : undefined,
    categories: toBuckets(
      Array.from(catCounts.entries()),
      (k) => CATEGORY_LABELS[k as TokenCategory] ?? k
    ),
    scripts: toBuckets(Array.from(scriptCounts.entries())),
    lengthHistogram,
  };
}

export function exportTokensToString(
  tokens: TokenEntry[],
  format: "json" | "csv"
): string {
  if (format === "json") {
    return JSON.stringify(tokens, null, 2);
  }
  const escapeCsv = (val: string) => {
    if (/[",\n\r]/.test(val)) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };
  const header = "id,raw,decoded,hex,byteLength,charLength,category,script,score,note";
  const rows = tokens.map((t) =>
    [
      t.id,
      escapeCsv(t.raw),
      escapeCsv(t.decoded),
      escapeCsv(t.hex),
      t.byteLength,
      t.charLength,
      t.category,
      escapeCsv(t.script),
      t.score ?? "",
      escapeCsv(t.note ?? ""),
    ].join(",")
  );
  return [header, ...rows].join("\n");
}
