#!/usr/bin/env node
// Build the kit gallery as a static web page.
//   node scripts/kit-gallery/build.mjs <app-checkout> <out-dir>
// Uses the app's node_modules for react, react-native-web, esbuild and the
// Ionicons font, so shared itself gains no web dependencies.
import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const [appDir, outDir] = process.argv.slice(2).map((p) => resolve(p));
if (!appDir || !outDir) { console.error('usage: build.mjs <app-checkout> <out-dir>'); process.exit(2); }
const here = dirname(fileURLToPath(import.meta.url));
const nm = join(appDir, 'node_modules');
const req = createRequire(join(nm, 'noop.js'));
const esbuild = req('esbuild');

mkdirSync(outDir, { recursive: true });
await esbuild.build({
  entryPoints: [join(here, 'entry.tsx')],
  bundle: true,
  minify: true,
  outfile: join(outDir, 'gallery.js'),
  format: 'iife',
  jsx: 'automatic',
  loader: { '.js': 'jsx' },
  resolveExtensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.js', '.json'],
  nodePaths: [nm],
  alias: {
    'react-native': join(nm, 'react-native-web'),
    react: join(nm, 'react'),
    'react-dom': join(nm, 'react-dom'),
  },
  define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false', global: 'window' },
  logLevel: 'warning',
});
copyFileSync(req.resolve('@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf'), join(outDir, 'Ionicons.ttf'));
writeFileSync(join(outDir, 'index.html'), `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>DappGo 元件總表</title>
<style>
@font-face { font-family: 'Ionicons'; src: url('./Ionicons.ttf') format('truetype'); }
html, body, #root { height: 100%; margin: 0; background: #ececea; }
body { font-family: -apple-system, BlinkMacSystemFont, 'PingFang TC', 'Noto Sans TC', sans-serif; }
</style></head>
<body><div id="root"></div><script src="./gallery.js"></script></body></html>
`);
// Same page shaped for a claude.ai Artifact (the host adds the doctype skeleton).
writeFileSync(join(outDir, 'artifact.html'), `<title>DappGo 元件總表</title>
<style>
/* Single deliberate look: a neutral review table; each panel carries its own app theme. */
:root { --page: #ececea; color-scheme: light; }
@font-face { font-family: 'Ionicons'; src: url('./Ionicons.ttf') format('truetype'); }
html, body { height: 100%; }
body { background: var(--page); font-family: -apple-system, BlinkMacSystemFont, 'PingFang TC', 'Noto Sans TC', sans-serif; }
#root { min-height: 100%; display: flex; }
</style>
<div id="root"></div>
<script src="./gallery.js"></script>
`);
console.log('kit gallery →', outDir);
