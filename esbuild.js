const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

const production = process.argv.includes("--production");
const watch = process.argv.includes("--watch");
const tests = process.argv.includes("--tests");

async function main() {
  if (tests) {
    const testDir = path.join(__dirname, "test");
    const testFiles = fs
      .readdirSync(testDir)
      .filter((f) => f.endsWith(".test.ts"))
      .map((f) => path.join(testDir, f));

    await esbuild.build({
      entryPoints: testFiles,
      bundle: true,
      format: "cjs",
      platform: "node",
      target: "node20",
      outdir: "dist-test",
      sourcemap: true,
      external: ["vscode"],
    });
    return;
  }

  const extCtx = await esbuild.context({
    entryPoints: ["src/extension.ts"],
    bundle: true,
    format: "cjs",
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: "node",
    target: "node20",
    outfile: "dist/extension.js",
    external: ["vscode"],
    logLevel: "info",
  });

  const webviewCtx = await esbuild.context({
    entryPoints: ["src/webview/main.ts"],
    bundle: true,
    format: "iife",
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: "browser",
    target: "es2022",
    outfile: "dist/webview.js",
    logLevel: "info",
  });

  if (watch) {
    await Promise.all([extCtx.watch(), webviewCtx.watch()]);
  } else {
    await Promise.all([extCtx.rebuild(), webviewCtx.rebuild()]);
    await Promise.all([extCtx.dispose(), webviewCtx.dispose()]);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
