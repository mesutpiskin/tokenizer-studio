import {
  DecodeResult,
  EncodeResult,
  ScriptGroup,
  TokenCategory,
  TokenEntry,
  TokenizerMetadata,
} from "../types";
import {
  CATEGORY_LABELS,
  GroupByField,
  SearchMode,
  SortField,
  TokenQueryParams,
  TokenQueryResult,
  TokenizerAnalytics,
} from "../engine/query";
import { WEBVIEW_CSS } from "./styles";

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
};

const vscode = acquireVsCodeApi();

// Inject styles once
const styleEl = document.createElement("style");
styleEl.textContent = WEBVIEW_CSS;
document.head.appendChild(styleEl);

type TabId = "explorer" | "playground" | "analytics";

interface AppState {
  metadata: TokenizerMetadata | null;
  analytics: TokenizerAnalytics | null;
  activeTab: TabId;
  query: TokenQueryParams;
  queryResult: TokenQueryResult | null;
  selectedToken: TokenEntry | null;
  encodeText: string;
  encodeResult: EncodeResult | null;
  decodeInput: string;
  decodeResult: DecodeResult | null;
  toastMessage: string | null;
  errorMessage: string | null;
}

const state: AppState = {
  metadata: null,
  analytics: null,
  activeTab: "explorer",
  query: {
    search: "",
    searchMode: "contains",
    caseSensitive: false,
    category: "all",
    script: "all",
    sortBy: "id",
    sortDir: "asc",
    groupBy: "none",
    selectedGroup: undefined,
    page: 1,
    pageSize: 100,
  },
  queryResult: null,
  selectedToken: null,
  encodeText: "Hello world! Merhaba dünya — AI Tokenizer Studio 2026 🚀",
  encodeResult: null,
  decodeInput: "",
  decodeResult: null,
  toastMessage: null,
  errorMessage: null,
};

let queryReqId = 0;
let encodeReqId = 0;
let decodeReqId = 0;
let searchTimer: number | undefined;
let encodeTimer: number | undefined;
let decodeTimer: number | undefined;
let toastTimer: number | undefined;

function escHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderVisibleToken(text: string): string {
  if (text.length === 0) {
    return `<span class="tl-ws">∅</span>`;
  }
  let out = "";
  for (const ch of text) {
    if (ch === " ") out += `<span class="tl-ws">·</span>`;
    else if (ch === "\n") out += `<span class="tl-ws">↵</span>`;
    else if (ch === "\r") out += `<span class="tl-ws">␍</span>`;
    else if (ch === "\t") out += `<span class="tl-ws">⇥</span>`;
    else out += escHtml(ch);
  }
  return out;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatCodepoints(text: string): string {
  return Array.from(text)
    .slice(0, 16)
    .map((ch) => {
      const cp = ch.codePointAt(0) ?? 0;
      return `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
    })
    .join(" ");
}

function sendQuery(): void {
  const reqId = ++queryReqId;
  vscode.postMessage({
    type: "query",
    requestId: reqId,
    params: state.query,
  });
}

function sendEncode(): void {
  if (!state.metadata?.supportsEncode) return;
  const reqId = ++encodeReqId;
  vscode.postMessage({
    type: "encode",
    requestId: reqId,
    text: state.encodeText,
  });
}

function sendDecode(): void {
  if (!state.metadata?.supportsDecode) return;
  const reqId = ++decodeReqId;
  vscode.postMessage({
    type: "decode",
    requestId: reqId,
    input: state.decodeInput,
  });
}

function showToast(msg: string): void {
  state.toastMessage = msg;
  renderToastOnly();
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    state.toastMessage = null;
    renderToastOnly();
  }, 2200);
}

function renderToastOnly(): void {
  const existing = document.getElementById("tl-toast-el");
  if (existing) existing.remove();
  if (!state.toastMessage) return;
  const el = document.createElement("div");
  el.id = "tl-toast-el";
  el.className = "tl-toast";
  el.textContent = state.toastMessage;
  document.body.appendChild(el);
}

function render(): void {
  const app = document.getElementById("app");
  if (!app || !state.metadata) return;

  const meta = state.metadata;
  const activeEl = document.activeElement as HTMLElement | null;
  const activeId = activeEl?.id || "";
  const selStart =
    activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement
      ? activeEl.selectionStart
      : null;
  const selEnd =
    activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement
      ? activeEl.selectionEnd
      : null;

  app.innerHTML = `
    <div class="tl-shell">
      ${renderHeader(meta)}
      ${state.errorMessage ? `<div class="tl-error-banner">${escHtml(state.errorMessage)}</div>` : ""}
      ${renderTabs(meta)}
      <div class="tl-body">
        ${state.activeTab === "explorer" ? renderExplorer(meta) : ""}
        ${state.activeTab === "playground" ? renderPlayground(meta) : ""}
        ${state.activeTab === "analytics" ? renderAnalytics(meta) : ""}
      </div>
    </div>
  `;

  bindEvents();
  renderToastOnly();

  // Restore focus & caret position for smooth typing
  if (activeId) {
    const restored = document.getElementById(activeId);
    if (restored) {
      restored.focus();
      if (
        (restored instanceof HTMLInputElement || restored instanceof HTMLTextAreaElement) &&
        selStart !== null &&
        selEnd !== null
      ) {
        try {
          restored.setSelectionRange(selStart, selEnd);
        } catch {
          // ignore unsupported input types
        }
      }
    }
  }
}

function renderHeader(meta: TokenizerMetadata): string {
  return `
    <header class="tl-header">
      <div>
        <div class="tl-title-row">
          <span class="tl-logo">TS</span>
          <span class="tl-filename">${escHtml(meta.fileName)}</span>
          <span class="tl-badge">${escHtml(meta.formatLabel)}</span>
        </div>
        <div class="tl-stats-strip" style="margin-top:6px;">
          <span>Vocab: <strong>${meta.vocabSize.toLocaleString()}</strong></span>
          <span>Special: <strong>${meta.specialTokenCount.toLocaleString()}</strong></span>
          ${meta.byteTokenCount > 0 ? `<span>Byte/Hex: <strong>${meta.byteTokenCount.toLocaleString()}</strong></span>` : ""}
          ${meta.mergeCount > 0 ? `<span>Merges: <strong>${meta.mergeCount.toLocaleString()}</strong></span>` : ""}
          <span>Size: <strong>${formatBytes(meta.fileSizeBytes)}</strong></span>
        </div>
      </div>
      <div class="tl-header-actions">
        <button class="tl-btn" data-action="export-json" title="Export filtered tokens as JSON">Export JSON</button>
        <button class="tl-btn" data-action="export-csv" title="Export filtered tokens as CSV">Export CSV</button>
        <button class="tl-btn" data-action="open-raw" title="Open original file in VS Code text editor">Raw File</button>
      </div>
    </header>
  `;
}

function renderTabs(meta: TokenizerMetadata): string {
  return `
    <nav class="tl-tabs">
      <button class="tl-tab ${state.activeTab === "explorer" ? "active" : ""}" data-tab="explorer">
        Vocabulary Explorer (${meta.vocabSize.toLocaleString()})
      </button>
      <button class="tl-tab ${state.activeTab === "playground" ? "active" : ""}" data-tab="playground">
        Encode / Decode Playground
      </button>
      <button class="tl-tab ${state.activeTab === "analytics" ? "active" : ""}" data-tab="analytics">
        Analytics &amp; Metadata
      </button>
    </nav>
  `;
}

function renderExplorer(meta: TokenizerMetadata): string {
  const q = state.query;
  const res = state.queryResult;

  const categoryOptions: Array<{ value: "all" | TokenCategory; label: string }> = [
    { value: "all", label: "All Categories" },
    ...(Object.keys(CATEGORY_LABELS) as TokenCategory[]).map((k) => ({
      value: k,
      label: CATEGORY_LABELS[k],
    })),
  ];

  const scriptOptions: Array<"all" | ScriptGroup> = [
    "all",
    "ASCII",
    "Latin Extended",
    "CJK",
    "Cyrillic",
    "Arabic / RTL",
    "Emoji / Symbols",
    "Raw Bytes",
    "Special / Control",
    "Other Unicode",
  ];

  const sortArrow = (field: SortField) =>
    q.sortBy === field ? (q.sortDir === "asc" ? " ▲" : " ▼") : "";

  return `
    <div style="display:flex; flex-direction:column; gap:10px;">
      <div class="tl-controls">
        <div class="tl-search-wrap">
          <input
            id="tl-search-input"
            class="tl-input"
            type="text"
            placeholder="Search tokens by text, ID, raw piece..."
            value="${escHtml(q.search)}"
          />
          <select id="tl-search-mode" class="tl-select" title="Search Mode">
            <option value="contains" ${q.searchMode === "contains" ? "selected" : ""}>Contains</option>
            <option value="regex" ${q.searchMode === "regex" ? "selected" : ""}>Regex</option>
            <option value="exact-id" ${q.searchMode === "exact-id" ? "selected" : ""}>Exact ID</option>
            <option value="hex" ${q.searchMode === "hex" ? "selected" : ""}>Hex Bytes</option>
          </select>
          <label class="tl-checkbox" title="Case Sensitive">
            <input id="tl-case-sensitive" type="checkbox" ${q.caseSensitive ? "checked" : ""} />
            Aa
          </label>
        </div>

        <div class="tl-control-group">
          <span>Category:</span>
          <select id="tl-filter-cat" class="tl-select">
            ${categoryOptions
              .map(
                (o) =>
                  `<option value="${o.value}" ${q.category === o.value ? "selected" : ""}>${escHtml(o.label)}</option>`
              )
              .join("")}
          </select>
        </div>

        <div class="tl-control-group">
          <span>Script:</span>
          <select id="tl-filter-script" class="tl-select">
            ${scriptOptions
              .map(
                (s) =>
                  `<option value="${escHtml(s)}" ${q.script === s ? "selected" : ""}>${s === "all" ? "All Scripts" : escHtml(s)}</option>`
              )
              .join("")}
          </select>
        </div>

        <div class="tl-control-group">
          <span>Group by:</span>
          <select id="tl-group-by" class="tl-select">
            <option value="none" ${q.groupBy === "none" ? "selected" : ""}>None</option>
            <option value="category" ${q.groupBy === "category" ? "selected" : ""}>Category</option>
            <option value="length" ${q.groupBy === "length" ? "selected" : ""}>Token Length</option>
            <option value="script" ${q.groupBy === "script" ? "selected" : ""}>Script / Charset</option>
            ${meta.hasScores ? `<option value="score" ${q.groupBy === "score" ? "selected" : ""}>Score Bucket</option>` : ""}
          </select>
        </div>

        <div class="tl-control-group">
          <span>Sort:</span>
          <select id="tl-sort-by" class="tl-select">
            <option value="id" ${q.sortBy === "id" ? "selected" : ""}>Token ID</option>
            <option value="decoded" ${q.sortBy === "decoded" ? "selected" : ""}>Decoded Text</option>
            <option value="raw" ${q.sortBy === "raw" ? "selected" : ""}>Raw Piece</option>
            <option value="charLength" ${q.sortBy === "charLength" ? "selected" : ""}>Char Length</option>
            <option value="byteLength" ${q.sortBy === "byteLength" ? "selected" : ""}>Byte Length</option>
            ${meta.hasScores ? `<option value="score" ${q.sortBy === "score" ? "selected" : ""}>Score</option>` : ""}
            <option value="category" ${q.sortBy === "category" ? "selected" : ""}>Category</option>
          </select>
          <button id="tl-sort-dir" class="tl-btn tl-btn-sm" title="Toggle Sort Direction">
            ${q.sortDir === "asc" ? "↑ Asc" : "↓ Desc"}
          </button>
        </div>

        ${
          q.search || q.category !== "all" || q.script !== "all" || q.groupBy !== "none"
            ? `<button class="tl-btn tl-btn-sm" data-action="reset-filters">Reset</button>`
            : ""
        }
      </div>

      ${res?.regexError ? `<div class="tl-error-banner">Invalid regular expression: ${escHtml(res.regexError)}</div>` : ""}

      ${res?.groups && res.groups.length > 0 ? renderGroupsGrid(res.groups, q.selectedGroup) : ""}

      ${state.selectedToken ? renderSelectedTokenDetail(state.selectedToken, meta) : ""}

      <div class="tl-table-wrap">
        <table class="tl-table">
          <thead>
            <tr>
              <th data-sort="id">ID${sortArrow("id")}</th>
              <th data-sort="decoded">Decoded Text${sortArrow("decoded")}</th>
              <th data-sort="raw">Raw Token${sortArrow("raw")}</th>
              <th data-sort="category">Category${sortArrow("category")}</th>
              <th>Script</th>
              <th data-sort="charLength">Len${sortArrow("charLength")}</th>
              <th data-sort="byteLength">Bytes${sortArrow("byteLength")}</th>
              ${meta.hasScores ? `<th data-sort="score">Score${sortArrow("score")}</th>` : ""}
              <th>UTF-8 Hex</th>
            </tr>
          </thead>
          <tbody>
            ${
              res && res.items.length > 0
                ? res.items
                    .map((t) => {
                      const selected = state.selectedToken?.id === t.id ? "selected" : "";
                      return `
                        <tr class="${selected}" data-token-id="${t.id}">
                          <td class="tl-mono">${t.id}</td>
                          <td class="tl-decoded-cell" title="${escHtml(t.decoded)}">${renderVisibleToken(t.decoded)}</td>
                          <td class="tl-raw-cell" title="${escHtml(t.raw)}">${escHtml(t.raw)}</td>
                          <td><span class="tl-cat tl-cat-${t.category}">${escHtml(CATEGORY_LABELS[t.category] ?? t.category)}</span></td>
                          <td style="font-size:11.5px; color:var(--tl-fg-muted); white-space:nowrap;">${escHtml(t.script)}</td>
                          <td class="tl-mono">${t.charLength}</td>
                          <td class="tl-mono">${t.byteLength}</td>
                          ${meta.hasScores ? `<td class="tl-mono">${t.score !== undefined ? t.score.toFixed(4) : "—"}</td>` : ""}
                          <td class="tl-hex-cell" title="${escHtml(t.hex)}">${escHtml(t.hex)}</td>
                        </tr>
                      `;
                    })
                    .join("")
                : `<tr><td colspan="${meta.hasScores ? 9 : 8}" style="text-align:center; padding:24px; color:var(--tl-fg-muted);">No tokens match your current filters.</td></tr>`
            }
          </tbody>
        </table>
      </div>

      ${res ? renderPagination(res) : ""}
    </div>
  `;
}

function renderGroupsGrid(
  groups: NonNullable<TokenQueryResult["groups"]>,
  selectedGroup?: string
): string {
  return `
    <div style="display:flex; flex-direction:column; gap:6px;">
      <div style="display:flex; align-items:center; justify-content:space-between;">
        <span style="font-size:12px; color:var(--tl-fg-muted);">
          Showing <strong>${groups.length}</strong> groups — click a group card to filter the table
        </span>
        ${
          selectedGroup
            ? `<button class="tl-btn tl-btn-sm" data-group-select="">Show All Groups</button>`
            : ""
        }
      </div>
      <div class="tl-groups-grid">
        ${groups
          .map(
            (g) => `
              <div class="tl-group-card ${selectedGroup === g.key ? "active" : ""}" data-group-select="${escHtml(g.key)}">
                <div class="tl-group-head">
                  <span class="tl-group-title">${escHtml(g.label)}</span>
                  <span class="tl-group-count">${g.count.toLocaleString()} (${g.percentage}%)</span>
                </div>
                <div class="tl-bar-track">
                  <div class="tl-bar-fill" style="width:${Math.max(2, g.percentage)}%"></div>
                </div>
                <div class="tl-group-samples">
                  ${g.sampleTokens
                    .map(
                      (st) =>
                        `<span class="tl-mini-chip" title="ID ${st.id}">${renderVisibleToken(st.decoded)}</span>`
                    )
                    .join("")}
                </div>
              </div>
            `
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderSelectedTokenDetail(t: TokenEntry, meta: TokenizerMetadata): string {
  return `
    <div class="tl-detail-card">
      <div class="tl-detail-grid">
        <div class="tl-detail-item">
          <span>Token ID</span>
          <strong class="tl-mono">${t.id}</strong>
        </div>
        <div class="tl-detail-item">
          <span>Decoded</span>
          <strong class="tl-mono">${renderVisibleToken(t.decoded)}</strong>
        </div>
        <div class="tl-detail-item">
          <span>Raw</span>
          <strong class="tl-mono">${escHtml(t.raw)}</strong>
        </div>
        <div class="tl-detail-item">
          <span>Codepoints</span>
          <strong class="tl-mono">${escHtml(formatCodepoints(t.decoded) || "—")}</strong>
        </div>
        <div class="tl-detail-item">
          <span>UTF-8 Hex (${t.byteLength}B)</span>
          <strong class="tl-mono">${escHtml(t.hex || "—")}</strong>
        </div>
        ${
          t.note
            ? `<div class="tl-detail-item"><span>Note</span><strong>${escHtml(t.note)}</strong></div>`
            : ""
        }
      </div>
      <div style="display:flex; gap:5px; flex-wrap:wrap;">
        <button class="tl-btn tl-btn-sm" data-copy-token="id">Copy ID</button>
        <button class="tl-btn tl-btn-sm" data-copy-token="decoded">Copy Text</button>
        <button class="tl-btn tl-btn-sm" data-copy-token="json">Copy JSON</button>
        ${
          meta.supportsDecode
            ? `<button class="tl-btn tl-btn-sm tl-btn-primary" data-send-decode="${t.id}">Send to Decode</button>`
            : ""
        }
        <button class="tl-btn tl-btn-sm" data-action="close-detail">✕</button>
      </div>
    </div>
  `;
}

function renderPagination(res: TokenQueryResult): string {
  const start = res.totalMatched === 0 ? 0 : (res.page - 1) * res.pageSize + 1;
  const end = Math.min(res.totalMatched, res.page * res.pageSize);
  return `
    <div class="tl-pagination">
      <div>
        Showing <strong>${start.toLocaleString()}–${end.toLocaleString()}</strong> of
        <strong>${res.totalMatched.toLocaleString()}</strong> matched tokens
      </div>
      <div class="tl-page-btns">
        <span>Rows:</span>
        <select id="tl-page-size" class="tl-select">
          ${[50, 100, 250, 500]
            .map(
              (n) =>
                `<option value="${n}" ${res.pageSize === n ? "selected" : ""}>${n}</option>`
            )
            .join("")}
        </select>
        <button class="tl-btn tl-btn-sm" data-page="1" ${res.page <= 1 ? "disabled" : ""}>«</button>
        <button class="tl-btn tl-btn-sm" data-page="${res.page - 1}" ${res.page <= 1 ? "disabled" : ""}>‹ Prev</button>
        <span class="tl-mono">Page ${res.page} / ${res.totalPages.toLocaleString()}</span>
        <button class="tl-btn tl-btn-sm" data-page="${res.page + 1}" ${res.page >= res.totalPages ? "disabled" : ""}>Next ›</button>
        <button class="tl-btn tl-btn-sm" data-page="${res.totalPages}" ${res.page >= res.totalPages ? "disabled" : ""}>»</button>
      </div>
    </div>
  `;
}

function renderPlayground(meta: TokenizerMetadata): string {
  const enc = state.encodeResult;
  const dec = state.decodeResult;

  return `
    <div class="tl-playground-grid">
      <section class="tl-panel">
        <div class="tl-panel-header">
          <span class="tl-panel-title">Encode (Text → Token IDs)</span>
          <div class="tl-sample-btns">
            <button class="tl-btn tl-btn-sm" data-sample="en">English</button>
            <button class="tl-btn tl-btn-sm" data-sample="tr">Türkçe</button>
            <button class="tl-btn tl-btn-sm" data-sample="code">Code</button>
            <button class="tl-btn tl-btn-sm" data-sample="emoji">Emoji &amp; JSON</button>
          </div>
        </div>

        ${
          !meta.supportsEncode
            ? `<div class="tl-error-banner">This file format (${escHtml(meta.formatLabel)}) does not contain a full vocabulary for encoding.</div>`
            : `
              <textarea
                id="tl-encode-input"
                class="tl-textarea"
                placeholder="Type or paste any text to tokenize..."
              >${escHtml(state.encodeText)}</textarea>

              ${
                enc
                  ? `
                    <div class="tl-metrics-row">
                      <span>Tokens: <strong>${enc.tokenCount}</strong></span>
                      <span>Chars: <strong>${enc.charCount}</strong></span>
                      <span>Bytes: <strong>${enc.byteCount}</strong></span>
                      <span>Chars/Token: <strong>${enc.charsPerToken}</strong></span>
                      <span style="color:var(--tl-fg-muted);">${escHtml(enc.algorithm)}</span>
                    </div>

                    <div class="tl-chips-box">
                      ${enc.tokens
                        .map(
                          (tok, idx) => `
                            <span
                              class="tl-token-chip tl-chip-c${idx % 6}"
                              title="ID: ${tok.id} | Raw: ${escHtml(tok.raw)} | Hex: ${escHtml(tok.hex)} (${tok.byteLength}B)"
                              data-chip-copy="${tok.id}"
                            >
                              <span>${renderVisibleToken(tok.decoded)}</span>
                              <span class="tl-chip-id">${tok.id}</span>
                            </span>
                          `
                        )
                        .join("")}
                    </div>

                    <div class="tl-panel-header">
                      <span style="font-size:11.5px; color:var(--tl-fg-muted);">Token IDs Array</span>
                      <div style="display:flex; gap:6px;">
                        <button class="tl-btn tl-btn-sm" data-action="copy-encoded-ids">Copy IDs</button>
                        <button class="tl-btn tl-btn-sm tl-btn-primary" data-action="send-encoded-to-decode">Decode These →</button>
                      </div>
                    </div>
                    <div class="tl-ids-box">[${enc.ids.join(", ")}]</div>
                  `
                  : ""
              }
            `
        }
      </section>

      <section class="tl-panel">
        <div class="tl-panel-header">
          <span class="tl-panel-title">Decode (Token IDs → Text)</span>
          <div style="display:flex; gap:6px;">
            <button class="tl-btn tl-btn-sm" data-action="copy-decoded-text" ${!dec ? "disabled" : ""}>Copy Text</button>
            <button class="tl-btn tl-btn-sm" data-action="clear-decode">Clear</button>
          </div>
        </div>

        ${
          !meta.supportsDecode
            ? `<div class="tl-error-banner">This file format (${escHtml(meta.formatLabel)}) does not support ID-to-text decoding.</div>`
            : `
              <textarea
                id="tl-decode-input"
                class="tl-textarea"
                placeholder="Paste token IDs, e.g. [15496, 995] or 15496, 995 or 15496 995"
              >${escHtml(state.decodeInput)}</textarea>

              ${
                dec && dec.unknownIds.length > 0
                  ? `<div class="tl-error-banner">Unknown token IDs (${dec.unknownIds.length}): ${dec.unknownIds.slice(0, 12).join(", ")}${dec.unknownIds.length > 12 ? "..." : ""}</div>`
                  : ""
              }

              <div style="font-size:11.5px; color:var(--tl-fg-muted);">Decoded Output</div>
              <div class="tl-decoded-output">${dec ? escHtml(dec.text) : `<span style="color:var(--tl-fg-muted);">Enter token IDs above to decode...</span>`}</div>

              ${
                dec && dec.tokens.length > 0
                  ? `
                    <div style="font-size:11.5px; color:var(--tl-fg-muted);">Token Breakdown (${dec.tokens.length} tokens, ${dec.totalBytes} bytes)</div>
                    <div class="tl-chips-box">
                      ${dec.tokens
                        .map(
                          (tok, idx) => `
                            <span
                              class="tl-token-chip ${tok.unknown ? "tl-chip-unknown" : `tl-chip-c${idx % 6}`}"
                              title="ID: ${tok.id} | Raw: ${escHtml(tok.raw)} | Hex: ${escHtml(tok.hex)}"
                            >
                              <span>${tok.unknown ? `?${tok.id}` : renderVisibleToken(tok.decoded)}</span>
                              <span class="tl-chip-id">${tok.id}</span>
                            </span>
                          `
                        )
                        .join("")}
                    </div>
                  `
                  : ""
              }
            `
        }
      </section>
    </div>
  `;
}

function renderAnalytics(meta: TokenizerMetadata): string {
  const a = state.analytics;
  if (!a) return "";

  const metaRows: Array<[string, string]> = [
    ["File Name", meta.fileName],
    ["Format", meta.formatLabel],
    ["Model Type", meta.modelType],
    ["Vocabulary Size", meta.vocabSize.toLocaleString()],
    ["Special / Control Tokens", meta.specialTokenCount.toLocaleString()],
    ["Byte / Hex Tokens", meta.byteTokenCount.toLocaleString()],
    ["Merge Rules", meta.mergeCount.toLocaleString()],
    ["Byte-Level BPE", meta.byteLevel ? "Yes" : "No"],
    ["Metaspace (▁)", meta.metaspace ? "Yes" : "No"],
    ["Subword Prefix", meta.subwordPrefix ?? "None"],
    ...(meta.unkToken ? [["UNK Token", meta.unkToken] as [string, string]] : []),
    ...(meta.bosToken ? [["BOS Token", meta.bosToken] as [string, string]] : []),
    ...(meta.eosToken ? [["EOS Token", meta.eosToken] as [string, string]] : []),
    ...(meta.padToken ? [["PAD Token", meta.padToken] as [string, string]] : []),
    ...Object.entries(meta.extraInfo).map(([k, v]) => [k, String(v)] as [string, string]),
  ];

  return `
    <div style="display:flex; flex-direction:column; gap:14px;">
      <div class="tl-kpi-grid">
        <div class="tl-kpi">
          <div class="tl-kpi-label">Total Tokens</div>
          <div class="tl-kpi-value">${a.totalTokens.toLocaleString()}</div>
        </div>
        <div class="tl-kpi">
          <div class="tl-kpi-label">Avg Char Length</div>
          <div class="tl-kpi-value">${a.avgCharLength}</div>
        </div>
        <div class="tl-kpi">
          <div class="tl-kpi-label">Avg Byte Length</div>
          <div class="tl-kpi-value">${a.avgByteLength}</div>
        </div>
        <div class="tl-kpi">
          <div class="tl-kpi-label">Max Token Chars</div>
          <div class="tl-kpi-value">${a.maxCharLength}</div>
        </div>
        ${
          a.scoreStats
            ? `
              <div class="tl-kpi">
                <div class="tl-kpi-label">Score Range</div>
                <div class="tl-kpi-value" style="font-size:15px;">${a.scoreStats.min} … ${a.scoreStats.max}</div>
              </div>
            `
            : ""
        }
      </div>

      <div class="tl-analytics-grid">
        <div class="tl-panel">
          <div class="tl-panel-title">Category Distribution (click to filter)</div>
          ${a.categories
            .map(
              (b) => `
                <div class="tl-dist-row" data-jump-cat="${escHtml(b.key)}">
                  <div class="tl-dist-label">
                    <span>${escHtml(b.label)}</span>
                    <span class="tl-mono">${b.count.toLocaleString()} (${b.percentage}%)</span>
                  </div>
                  <div class="tl-bar-track"><div class="tl-bar-fill" style="width:${Math.max(1.5, b.percentage)}%"></div></div>
                </div>
              `
            )
            .join("")}
        </div>

        <div class="tl-panel">
          <div class="tl-panel-title">Script / Charset Distribution (click to filter)</div>
          ${a.scripts
            .map(
              (b) => `
                <div class="tl-dist-row" data-jump-script="${escHtml(b.key)}">
                  <div class="tl-dist-label">
                    <span>${escHtml(b.label)}</span>
                    <span class="tl-mono">${b.count.toLocaleString()} (${b.percentage}%)</span>
                  </div>
                  <div class="tl-bar-track"><div class="tl-bar-fill" style="width:${Math.max(1.5, b.percentage)}%"></div></div>
                </div>
              `
            )
            .join("")}
        </div>

        <div class="tl-panel">
          <div class="tl-panel-title">Token Length Histogram</div>
          ${a.lengthHistogram
            .map(
              (b) => `
                <div class="tl-dist-row" style="cursor:default;">
                  <div class="tl-dist-label">
                    <span>${escHtml(b.label)}</span>
                    <span class="tl-mono">${b.count.toLocaleString()} (${b.percentage}%)</span>
                  </div>
                  <div class="tl-bar-track"><div class="tl-bar-fill" style="width:${Math.max(1.5, b.percentage)}%"></div></div>
                </div>
              `
            )
            .join("")}
        </div>

        <div class="tl-panel">
          <div class="tl-panel-title">Tokenizer Metadata</div>
          <table class="tl-meta-table">
            <tbody>
              ${metaRows
                .map(
                  ([k, v]) =>
                    `<tr><td>${escHtml(k)}</td><td class="tl-mono">${escHtml(v)}</td></tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function bindEvents(): void {
  // Tabs
  document.querySelectorAll<HTMLElement>("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab as TabId;
      state.activeTab = tab;
      render();
      if (tab === "playground" && !state.encodeResult && state.metadata?.supportsEncode) {
        sendEncode();
      }
    });
  });

  // Header actions
  document.querySelectorAll<HTMLElement>("[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.action;
      if (action === "export-json") {
        vscode.postMessage({ type: "export", format: "json", params: state.query });
      } else if (action === "export-csv") {
        vscode.postMessage({ type: "export", format: "csv", params: state.query });
      } else if (action === "open-raw") {
        vscode.postMessage({ type: "openRawText" });
      } else if (action === "reset-filters") {
        state.query = {
          ...state.query,
          search: "",
          searchMode: "contains",
          caseSensitive: false,
          category: "all",
          script: "all",
          groupBy: "none",
          selectedGroup: undefined,
          page: 1,
        };
        sendQuery();
      } else if (action === "close-detail") {
        state.selectedToken = null;
        render();
      } else if (action === "copy-encoded-ids" && state.encodeResult) {
        vscode.postMessage({
          type: "copy",
          text: `[${state.encodeResult.ids.join(", ")}]`,
          label: "token IDs",
        });
      } else if (action === "send-encoded-to-decode" && state.encodeResult) {
        state.decodeInput = `[${state.encodeResult.ids.join(", ")}]`;
        render();
        sendDecode();
      } else if (action === "copy-decoded-text" && state.decodeResult) {
        vscode.postMessage({
          type: "copy",
          text: state.decodeResult.text,
          label: "decoded text",
        });
      } else if (action === "clear-decode") {
        state.decodeInput = "";
        state.decodeResult = null;
        render();
      }
    });
  });

  // Search & filters
  const searchInput = document.getElementById("tl-search-input") as HTMLInputElement | null;
  searchInput?.addEventListener("input", () => {
    state.query.search = searchInput.value;
    state.query.page = 1;
    if (searchTimer) window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => sendQuery(), 150);
  });

  const searchMode = document.getElementById("tl-search-mode") as HTMLSelectElement | null;
  searchMode?.addEventListener("change", () => {
    state.query.searchMode = searchMode.value as SearchMode;
    state.query.page = 1;
    sendQuery();
  });

  const caseSensitive = document.getElementById("tl-case-sensitive") as HTMLInputElement | null;
  caseSensitive?.addEventListener("change", () => {
    state.query.caseSensitive = caseSensitive.checked;
    state.query.page = 1;
    sendQuery();
  });

  const filterCat = document.getElementById("tl-filter-cat") as HTMLSelectElement | null;
  filterCat?.addEventListener("change", () => {
    state.query.category = filterCat.value as "all" | TokenCategory;
    state.query.page = 1;
    sendQuery();
  });

  const filterScript = document.getElementById("tl-filter-script") as HTMLSelectElement | null;
  filterScript?.addEventListener("change", () => {
    state.query.script = filterScript.value as "all" | ScriptGroup;
    state.query.page = 1;
    sendQuery();
  });

  const groupBy = document.getElementById("tl-group-by") as HTMLSelectElement | null;
  groupBy?.addEventListener("change", () => {
    state.query.groupBy = groupBy.value as GroupByField;
    state.query.selectedGroup = undefined;
    state.query.page = 1;
    sendQuery();
  });

  const sortBy = document.getElementById("tl-sort-by") as HTMLSelectElement | null;
  sortBy?.addEventListener("change", () => {
    state.query.sortBy = sortBy.value as SortField;
    state.query.page = 1;
    sendQuery();
  });

  const sortDirBtn = document.getElementById("tl-sort-dir");
  sortDirBtn?.addEventListener("click", () => {
    state.query.sortDir = state.query.sortDir === "asc" ? "desc" : "asc";
    state.query.page = 1;
    sendQuery();
  });

  // Table header sorting
  document.querySelectorAll<HTMLElement>("th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const field = th.dataset.sort as SortField;
      if (state.query.sortBy === field) {
        state.query.sortDir = state.query.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.query.sortBy = field;
        state.query.sortDir = "asc";
      }
      state.query.page = 1;
      sendQuery();
    });
  });

  // Group card selection
  document.querySelectorAll<HTMLElement>("[data-group-select]").forEach((el) => {
    el.addEventListener("click", () => {
      const key = el.dataset.groupSelect || "";
      state.query.selectedGroup =
        key === "" || state.query.selectedGroup === key ? undefined : key;
      state.query.page = 1;
      sendQuery();
    });
  });

  // Row selection
  document.querySelectorAll<HTMLElement>("tr[data-token-id]").forEach((row) => {
    row.addEventListener("click", () => {
      const id = parseInt(row.dataset.tokenId ?? "", 10);
      const found = state.queryResult?.items.find((t) => t.id === id) ?? null;
      state.selectedToken = found;
      render();
    });
  });

  // Detail copy buttons
  document.querySelectorAll<HTMLElement>("[data-copy-token]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const t = state.selectedToken;
      if (!t) return;
      const mode = btn.dataset.copyToken;
      if (mode === "id") {
        vscode.postMessage({ type: "copy", text: String(t.id), label: `ID ${t.id}` });
      } else if (mode === "decoded") {
        vscode.postMessage({ type: "copy", text: t.decoded, label: "token text" });
      } else if (mode === "json") {
        vscode.postMessage({ type: "copy", text: JSON.stringify(t, null, 2), label: "token JSON" });
      }
    });
  });

  document.querySelectorAll<HTMLElement>("[data-send-decode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.sendDecode ?? "";
      state.activeTab = "playground";
      state.decodeInput = state.decodeInput ? `${state.decodeInput}, ${id}` : id;
      render();
      sendDecode();
    });
  });

  // Pagination
  document.querySelectorAll<HTMLElement>("[data-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = parseInt(btn.dataset.page ?? "1", 10);
      if (!Number.isNaN(p) && p !== state.query.page) {
        state.query.page = p;
        sendQuery();
      }
    });
  });

  const pageSizeSel = document.getElementById("tl-page-size") as HTMLSelectElement | null;
  pageSizeSel?.addEventListener("change", () => {
    state.query.pageSize = parseInt(pageSizeSel.value, 10) || 100;
    state.query.page = 1;
    sendQuery();
  });

  // Playground encode/decode
  const encodeInput = document.getElementById("tl-encode-input") as HTMLTextAreaElement | null;
  encodeInput?.addEventListener("input", () => {
    state.encodeText = encodeInput.value;
    if (encodeTimer) window.clearTimeout(encodeTimer);
    encodeTimer = window.setTimeout(() => sendEncode(), 140);
  });

  const decodeInput = document.getElementById("tl-decode-input") as HTMLTextAreaElement | null;
  decodeInput?.addEventListener("input", () => {
    state.decodeInput = decodeInput.value;
    if (decodeTimer) window.clearTimeout(decodeTimer);
    decodeTimer = window.setTimeout(() => sendDecode(), 140);
  });

  document.querySelectorAll<HTMLElement>("[data-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const s = btn.dataset.sample;
      if (s === "en") {
        state.encodeText = "Tokenizer Studio inspects BPE, SentencePiece, Tiktoken, and WordPiece vocabularies right inside VS Code.";
      } else if (s === "tr") {
        state.encodeText = "Merhaba İstanbul! Türkçe karakterler (ç, ğ, ı, ö, ş, ü) nasıl token'lara ayrılıyor?";
      } else if (s === "code") {
        state.encodeText = `async function tokenize(text: string): Promise<number[]> {\n  return encoder.encode(text.trim());\n}`;
      } else if (s === "emoji") {
        state.encodeText = `{"model": "llama-3", "emoji": "🚀🔥✨", "tokens": [128000, 9906]}`;
      }
      render();
      sendEncode();
    });
  });

  document.querySelectorAll<HTMLElement>("[data-chip-copy]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const id = chip.dataset.chipCopy ?? "";
      vscode.postMessage({ type: "copy", text: id, label: `token ID ${id}` });
    });
  });

  // Analytics jump-to-filter
  document.querySelectorAll<HTMLElement>("[data-jump-cat]").forEach((row) => {
    row.addEventListener("click", () => {
      state.query.category = row.dataset.jumpCat as TokenCategory;
      state.query.script = "all";
      state.query.page = 1;
      state.activeTab = "explorer";
      render();
      sendQuery();
    });
  });

  document.querySelectorAll<HTMLElement>("[data-jump-script]").forEach((row) => {
    row.addEventListener("click", () => {
      state.query.script = row.dataset.jumpScript as ScriptGroup;
      state.query.category = "all";
      state.query.page = 1;
      state.activeTab = "explorer";
      render();
      sendQuery();
    });
  });
}

// Listen for messages from extension host
window.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== "object") return;

  switch (msg.type) {
    case "init":
      state.metadata = msg.metadata;
      state.analytics = msg.analytics;
      state.queryResult = msg.queryResult;
      state.errorMessage = null;
      render();
      break;

    case "queryResult":
      if (msg.requestId === queryReqId) {
        state.queryResult = msg.result;
        render();
      }
      break;

    case "encodeResult":
      if (msg.requestId === encodeReqId) {
        state.encodeResult = msg.result;
        render();
      }
      break;

    case "decodeResult":
      if (msg.requestId === decodeReqId) {
        state.decodeResult = msg.result;
        render();
      }
      break;

    case "toast":
      showToast(String(msg.message ?? ""));
      break;

    case "error":
      state.errorMessage = String(msg.message ?? "Unexpected error");
      render();
      break;
  }
});

// Tell extension host we are ready
vscode.postMessage({ type: "ready" });
