export const WEBVIEW_CSS = `
:root {
  --tl-radius: 6px;
  --tl-border: var(--vscode-panel-border, rgba(128, 128, 128, 0.25));
  --tl-bg: var(--vscode-editor-background, #1e1e1e);
  --tl-bg-elev: var(--vscode-sideBar-background, rgba(128, 128, 128, 0.08));
  --tl-bg-hover: var(--vscode-list-hoverBackground, rgba(128, 128, 128, 0.14));
  --tl-fg: var(--vscode-foreground, #cccccc);
  --tl-fg-muted: var(--vscode-descriptionForeground, #8c8c8c);
  --tl-accent: var(--vscode-textLink-foreground, #3794ff);
  --tl-btn-bg: var(--vscode-button-background, #0e639c);
  --tl-btn-fg: var(--vscode-button-foreground, #ffffff);
  --tl-btn-hover: var(--vscode-button-hoverBackground, #1177bb);
  --tl-btn-sec-bg: var(--vscode-button-secondaryBackground, rgba(128, 128, 128, 0.2));
  --tl-btn-sec-fg: var(--vscode-button-secondaryForeground, #cccccc);
  --tl-input-bg: var(--vscode-input-background, #3c3c3c);
  --tl-input-fg: var(--vscode-input-foreground, #cccccc);
  --tl-input-border: var(--vscode-input-border, rgba(128, 128, 128, 0.3));
  --tl-font-mono: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
}

* { box-sizing: border-box; }

body {
  margin: 0;
  padding: 0;
  background: var(--tl-bg);
  color: var(--tl-fg);
  font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  font-size: 13px;
  line-height: 1.45;
}

.tl-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100vh;
  color: var(--tl-fg-muted);
  font-size: 14px;
}

.tl-shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  max-width: 1600px;
  margin: 0 auto;
  padding: 14px 18px 24px;
  gap: 12px;
}

/* Header */
.tl-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--tl-border);
}

.tl-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.tl-logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: linear-gradient(135deg, #2563eb, #7c3aed);
  color: #fff;
  font-weight: 700;
  font-size: 13px;
  letter-spacing: -0.5px;
}

.tl-filename {
  font-size: 16px;
  font-weight: 600;
}

.tl-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(55, 148, 255, 0.16);
  color: var(--tl-accent);
  border: 1px solid rgba(55, 148, 255, 0.35);
}

.tl-stats-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 12px;
  color: var(--tl-fg-muted);
}

.tl-stats-strip strong {
  color: var(--tl-fg);
  font-weight: 600;
}

.tl-header-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

/* Buttons & Inputs */
.tl-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 4px;
  border: 1px solid transparent;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  background: var(--tl-btn-sec-bg);
  color: var(--tl-btn-sec-fg);
  transition: opacity 0.12s ease, background 0.12s ease;
}

.tl-btn:hover { opacity: 0.9; }
.tl-btn:disabled { opacity: 0.45; cursor: not-allowed; }

.tl-btn-primary {
  background: var(--tl-btn-bg);
  color: var(--tl-btn-fg);
}
.tl-btn-primary:hover { background: var(--tl-btn-hover); }

.tl-btn-sm {
  padding: 3px 7px;
  font-size: 11px;
}

.tl-input, .tl-select, .tl-textarea {
  background: var(--tl-input-bg);
  color: var(--tl-input-fg);
  border: 1px solid var(--tl-input-border);
  border-radius: 4px;
  padding: 5px 8px;
  font-size: 12px;
  font-family: inherit;
  outline: none;
}

.tl-input:focus, .tl-select:focus, .tl-textarea:focus {
  border-color: var(--tl-accent);
}

.tl-textarea {
  width: 100%;
  min-height: 110px;
  resize: vertical;
  font-family: var(--tl-font-mono);
  font-size: 12.5px;
  line-height: 1.5;
}

/* Tabs */
.tl-tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--tl-border);
}

.tl-tab {
  padding: 7px 14px;
  font-size: 12.5px;
  font-weight: 500;
  background: transparent;
  color: var(--tl-fg-muted);
  border: none;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}

.tl-tab:hover { color: var(--tl-fg); }
.tl-tab.active {
  color: var(--tl-fg);
  border-bottom-color: var(--tl-accent);
}

/* Controls Bar */
.tl-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 10px 12px;
  background: var(--tl-bg-elev);
  border: 1px solid var(--tl-border);
  border-radius: var(--tl-radius);
}

.tl-search-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 260px;
}

.tl-search-wrap .tl-input {
  flex: 1;
  min-width: 140px;
}

.tl-control-group {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--tl-fg-muted);
}

.tl-checkbox {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  cursor: pointer;
  user-select: none;
}

.tl-error-banner {
  padding: 7px 10px;
  border-radius: 4px;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.45);
  color: #f87171;
  font-size: 12px;
}

/* Group Cards */
.tl-groups-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 8px;
}

.tl-group-card {
  padding: 9px 11px;
  border-radius: var(--tl-radius);
  border: 1px solid var(--tl-border);
  background: var(--tl-bg-elev);
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease;
}

.tl-group-card:hover { background: var(--tl-bg-hover); }
.tl-group-card.active {
  border-color: var(--tl-accent);
  background: rgba(55, 148, 255, 0.1);
}

.tl-group-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 5px;
}

.tl-group-title { font-weight: 600; font-size: 12.5px; }
.tl-group-count { font-size: 11.5px; color: var(--tl-fg-muted); font-family: var(--tl-font-mono); }

.tl-bar-track {
  height: 5px;
  border-radius: 99px;
  background: rgba(128, 128, 128, 0.18);
  overflow: hidden;
  margin-bottom: 6px;
}

.tl-bar-fill {
  height: 100%;
  border-radius: 99px;
  background: var(--tl-accent);
}

.tl-group-samples {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.tl-mini-chip {
  font-family: var(--tl-font-mono);
  font-size: 10.5px;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(128, 128, 128, 0.16);
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Table */
.tl-table-wrap {
  border: 1px solid var(--tl-border);
  border-radius: var(--tl-radius);
  overflow-x: auto;
}

.tl-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}

.tl-table th {
  text-align: left;
  padding: 8px 10px;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--tl-fg-muted);
  background: var(--tl-bg-elev);
  border-bottom: 1px solid var(--tl-border);
  white-space: nowrap;
  user-select: none;
  cursor: pointer;
}

.tl-table th:hover { color: var(--tl-fg); }

.tl-table td {
  padding: 6px 10px;
  border-bottom: 1px solid rgba(128, 128, 128, 0.12);
  vertical-align: middle;
}

.tl-table tbody tr {
  cursor: pointer;
}

.tl-table tbody tr:hover {
  background: var(--tl-bg-hover);
}

.tl-table tbody tr.selected {
  background: rgba(55, 148, 255, 0.15);
}

.tl-mono {
  font-family: var(--tl-font-mono);
  font-size: 12px;
}

.tl-decoded-cell {
  font-family: var(--tl-font-mono);
  font-size: 12.5px;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tl-ws {
  color: var(--tl-accent);
  opacity: 0.7;
  font-weight: 600;
}

.tl-raw-cell {
  font-family: var(--tl-font-mono);
  font-size: 11.5px;
  color: var(--tl-fg-muted);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tl-hex-cell {
  font-family: var(--tl-font-mono);
  font-size: 11px;
  color: var(--tl-fg-muted);
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Category Pills */
.tl-cat {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.tl-cat-special { background: rgba(168, 85, 247, 0.2); color: #c084fc; }
.tl-cat-control { background: rgba(239, 68, 68, 0.2); color: #f87171; }
.tl-cat-byte { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
.tl-cat-whitespace { background: rgba(56, 189, 248, 0.2); color: #38bdf8; }
.tl-cat-number { background: rgba(16, 185, 129, 0.2); color: #34d399; }
.tl-cat-punctuation { background: rgba(244, 114, 182, 0.2); color: #f472b6; }
.tl-cat-subword { background: rgba(99, 102, 241, 0.2); color: #818cf8; }
.tl-cat-ascii { background: rgba(59, 130, 246, 0.18); color: #60a5fa; }
.tl-cat-multilingual { background: rgba(20, 184, 166, 0.2); color: #2dd4bf; }
.tl-cat-emoji { background: rgba(251, 146, 60, 0.22); color: #fb923c; }
.tl-cat-other { background: rgba(148, 163, 184, 0.2); color: #94a3b8; }

/* Detail Inspector Bar */
.tl-detail-card {
  padding: 10px 12px;
  border-radius: var(--tl-radius);
  border: 1px solid var(--tl-accent);
  background: var(--tl-bg-elev);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 10px;
  align-items: center;
}

.tl-detail-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12px;
}

.tl-detail-item span {
  display: block;
  font-size: 10.5px;
  color: var(--tl-fg-muted);
  text-transform: uppercase;
}

/* Pagination */
.tl-pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: var(--tl-fg-muted);
}

.tl-page-btns {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* Playground */
.tl-playground-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
  gap: 14px;
}

.tl-panel {
  border: 1px solid var(--tl-border);
  border-radius: var(--tl-radius);
  background: var(--tl-bg-elev);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tl-panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tl-panel-title {
  font-size: 13.5px;
  font-weight: 600;
}

.tl-sample-btns {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}

.tl-metrics-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  padding: 7px 10px;
  border-radius: 4px;
  background: var(--tl-bg);
  border: 1px solid var(--tl-border);
}

.tl-chips-box {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 10px;
  min-height: 64px;
  border-radius: 4px;
  background: var(--tl-bg);
  border: 1px solid var(--tl-border);
  align-content: flex-start;
}

.tl-token-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px;
  border-radius: 4px;
  font-family: var(--tl-font-mono);
  font-size: 12px;
  cursor: pointer;
  border: 1px solid transparent;
}

.tl-token-chip .tl-chip-id {
  font-size: 10px;
  opacity: 0.72;
}

.tl-chip-c0 { background: rgba(59, 130, 246, 0.22); border-color: rgba(59, 130, 246, 0.4); }
.tl-chip-c1 { background: rgba(16, 185, 129, 0.22); border-color: rgba(16, 185, 129, 0.4); }
.tl-chip-c2 { background: rgba(168, 85, 247, 0.22); border-color: rgba(168, 85, 247, 0.4); }
.tl-chip-c3 { background: rgba(245, 158, 11, 0.22); border-color: rgba(245, 158, 11, 0.4); }
.tl-chip-c4 { background: rgba(236, 72, 153, 0.22); border-color: rgba(236, 72, 153, 0.4); }
.tl-chip-c5 { background: rgba(20, 184, 166, 0.22); border-color: rgba(20, 184, 166, 0.4); }
.tl-chip-unknown { background: rgba(239, 68, 68, 0.25); border-color: rgba(239, 68, 68, 0.6); color: #fca5a5; }

.tl-ids-box {
  font-family: var(--tl-font-mono);
  font-size: 11.5px;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--tl-bg);
  border: 1px solid var(--tl-border);
  max-height: 90px;
  overflow-y: auto;
  word-break: break-all;
}

.tl-decoded-output {
  font-family: var(--tl-font-mono);
  font-size: 13px;
  padding: 10px;
  min-height: 80px;
  border-radius: 4px;
  background: var(--tl-bg);
  border: 1px solid var(--tl-border);
  white-space: pre-wrap;
  word-break: break-word;
}

/* Analytics */
.tl-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.tl-kpi {
  padding: 12px;
  border-radius: var(--tl-radius);
  border: 1px solid var(--tl-border);
  background: var(--tl-bg-elev);
}

.tl-kpi-label {
  font-size: 11px;
  color: var(--tl-fg-muted);
  text-transform: uppercase;
}

.tl-kpi-value {
  font-size: 20px;
  font-weight: 700;
  margin-top: 4px;
  font-family: var(--tl-font-mono);
}

.tl-analytics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 14px;
}

.tl-dist-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 4px 6px;
  border-radius: 4px;
  cursor: pointer;
}

.tl-dist-row:hover { background: var(--tl-bg-hover); }

.tl-dist-label {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
}

.tl-meta-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.tl-meta-table td {
  padding: 5px 8px;
  border-bottom: 1px solid rgba(128, 128, 128, 0.14);
}

.tl-meta-table td:first-child {
  color: var(--tl-fg-muted);
  width: 42%;
}

/* Toast */
.tl-toast {
  position: fixed;
  bottom: 18px;
  right: 18px;
  padding: 8px 14px;
  border-radius: 6px;
  background: var(--tl-btn-bg);
  color: var(--tl-btn-fg);
  font-size: 12px;
  font-weight: 500;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
  z-index: 9999;
}
`;
