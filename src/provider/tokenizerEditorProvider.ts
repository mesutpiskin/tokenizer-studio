import * as path from "path";
import * as vscode from "vscode";
import { TokenizerCodec, parseTokenIdInput } from "../engine/codec";
import {
  TokenQueryParams,
  computeAnalytics,
  exportTokensToString,
  filterAndSortTokens,
  queryTokens,
} from "../engine/query";
import { parseTokenizerBuffer } from "../parsers";
import { ParsedTokenizer } from "../types";

class TokenizerDocument implements vscode.CustomDocument {
  constructor(
    public readonly uri: vscode.Uri,
    public readonly parsed: ParsedTokenizer,
    public readonly codec: TokenizerCodec
  ) {}

  dispose(): void {
    // No unmanaged resources to release
  }
}

export class TokenizerEditorProvider
  implements vscode.CustomReadonlyEditorProvider<TokenizerDocument>
{
  public static readonly viewTypeDefault = "tokenizerStudio.viewer";
  public static readonly viewTypeOption = "tokenizerStudio.viewerOption";

  constructor(private readonly context: vscode.ExtensionContext) {}

  async openCustomDocument(
    uri: vscode.Uri,
    _openContext: vscode.CustomDocumentOpenContext,
    _token: vscode.CancellationToken
  ): Promise<TokenizerDocument> {
    const rawBytes = await vscode.workspace.fs.readFile(uri);
    const fileName = path.basename(uri.fsPath || uri.path);
    const parsed = parseTokenizerBuffer(rawBytes, {
      fileName,
      filePath: uri.scheme === "file" ? uri.fsPath : undefined,
    });
    const codec = new TokenizerCodec(parsed);
    return new TokenizerDocument(uri, parsed, codec);
  }

  async resolveCustomEditor(
    document: TokenizerDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.context.extensionUri, "dist"),
        vscode.Uri.joinPath(this.context.extensionUri, "media"),
      ],
    };

    webviewPanel.webview.html = this.getHtmlForWebview(webviewPanel.webview);

    const analytics = computeAnalytics(document.parsed.tokens);

    const defaultQuery: TokenQueryParams = {
      search: "",
      searchMode: "contains",
      caseSensitive: false,
      category: "all",
      script: "all",
      sortBy: "id",
      sortDir: "asc",
      groupBy: "none",
      page: 1,
      pageSize: 100,
    };

    webviewPanel.webview.onDidReceiveMessage(async (msg) => {
      try {
        switch (msg.type) {
          case "ready": {
            const initialResult = queryTokens(document.parsed.tokens, defaultQuery);
            webviewPanel.webview.postMessage({
              type: "init",
              metadata: document.parsed.metadata,
              analytics,
              queryResult: initialResult,
            });
            break;
          }

          case "query": {
            const params = msg.params as TokenQueryParams;
            const result = queryTokens(document.parsed.tokens, params);
            webviewPanel.webview.postMessage({
              type: "queryResult",
              requestId: msg.requestId,
              result,
            });
            break;
          }

          case "encode": {
            const text = typeof msg.text === "string" ? msg.text : "";
            const result = document.codec.encode(text);
            webviewPanel.webview.postMessage({
              type: "encodeResult",
              requestId: msg.requestId,
              result,
            });
            break;
          }

          case "decode": {
            const rawInput = typeof msg.input === "string" ? msg.input : "";
            const ids = parseTokenIdInput(rawInput);
            const result = document.codec.decode(ids);
            webviewPanel.webview.postMessage({
              type: "decodeResult",
              requestId: msg.requestId,
              result,
            });
            break;
          }

          case "copy": {
            if (typeof msg.text === "string") {
              await vscode.env.clipboard.writeText(msg.text);
              webviewPanel.webview.postMessage({
                type: "toast",
                message: msg.label ? `Copied ${msg.label}` : "Copied to clipboard",
              });
            }
            break;
          }

          case "export": {
            const format: "json" | "csv" = msg.format === "csv" ? "csv" : "json";
            const params = msg.params as Omit<TokenQueryParams, "page" | "pageSize">;
            const { matched } = filterAndSortTokens(document.parsed.tokens, params);
            const baseName = path.parse(document.parsed.metadata.fileName).name;
            const defaultUri = vscode.Uri.file(
              path.join(
                path.dirname(document.uri.fsPath || ""),
                `${baseName}-tokens.${format}`
              )
            );
            const saveUri = await vscode.window.showSaveDialog({
              defaultUri,
              filters:
                format === "json"
                  ? { JSON: ["json"] }
                  : { CSV: ["csv"] },
            });
            if (saveUri) {
              const content = exportTokensToString(matched, format);
              await vscode.workspace.fs.writeFile(
                saveUri,
                Buffer.from(content, "utf-8")
              );
              vscode.window.showInformationMessage(
                `Tokenizer Studio exported ${matched.length.toLocaleString()} tokens to ${path.basename(saveUri.fsPath)}.`
              );
            }
            break;
          }

          case "openRawText": {
            await vscode.commands.executeCommand(
              "vscode.openWith",
              document.uri,
              "default"
            );
            break;
          }
        }
      } catch (err) {
        webviewPanel.webview.postMessage({
          type: "error",
          message: (err as Error).message,
        });
      }
    });
  }

  private getHtmlForWebview(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, "dist", "webview.js")
    );
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <title>Tokenizer Studio</title>
</head>
<body>
  <div id="app">
    <div class="tl-loading">Loading tokenizer...</div>
  </div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < 32; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
