import * as vscode from "vscode";
import { TokenizerEditorProvider } from "./provider/tokenizerEditorProvider";

export function activate(context: vscode.ExtensionContext): void {
  const provider = new TokenizerEditorProvider(context);

  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      TokenizerEditorProvider.viewTypeDefault,
      provider,
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      }
    ),
    vscode.window.registerCustomEditorProvider(
      TokenizerEditorProvider.viewTypeOption,
      provider,
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      }
    )
  );

  context.subscriptions.push(
    vscode.commands.registerCommand(
      "tokenizerStudio.openFile",
      async (uri?: vscode.Uri) => {
        let targetUri = uri;
        if (!targetUri) {
          const picked = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: "Inspect with Tokenizer Studio",
            filters: {
              "Tokenizer Files": [
                "json",
                "model",
                "tiktoken",
                "spm",
                "bpe",
                "txt",
              ],
              "All Files": ["*"],
            },
          });
          if (!picked || picked.length === 0) return;
          targetUri = picked[0];
        }

        await vscode.commands.executeCommand(
          "vscode.openWith",
          targetUri,
          TokenizerEditorProvider.viewTypeOption
        );
      }
    ),

    vscode.commands.registerCommand("tokenizerStudio.openActiveFile", async () => {
      const activeUri = vscode.window.activeTextEditor?.document.uri;
      if (!activeUri) {
        vscode.window.showWarningMessage(
          "Tokenizer Studio: Open a tokenizer file first, or run 'Tokenizer Studio: Open Tokenizer File'."
        );
        return;
      }
      await vscode.commands.executeCommand(
        "vscode.openWith",
        activeUri,
        TokenizerEditorProvider.viewTypeOption
      );
    })
  );
}

export function deactivate(): void {
  // Nothing to clean up
}
