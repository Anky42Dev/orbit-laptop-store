import { readFile, readdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const imageTypes = { '.png': 'image/png', '.webp': 'image/webp' };

async function collectAssets(directory, prefix = './') {
  const files = await readdir(directory, { withFileTypes: true });
  const entries = await Promise.all(files.map(async file => {
    const path = `${directory}/${file.name}`;
    const key = prefix + file.name;
    if (file.isDirectory()) return collectAssets(path, key + '/');
    const extension = extname(file.name);
    if (extension in imageTypes) {
      const bytes = await readFile(path);
      return [[key, `data:${imageTypes[extension]};base64,${bytes.toString('base64')}`]];
    }
    if (extension === '.obj' || extension === '.mtl') {
      return [[key, await readFile(path, 'utf8')]];
    }
    return [];
  }));
  return entries.flat();
}

// Retain the standalone preview opened by double-clicking index.html.
const html = await readFile('dist/index.html', 'utf8');
const scriptTag = /<script type="module"[^>]* src="\.\/([^"]+)"><\/script>/;
const styleTag = /<link rel="stylesheet"[^>]* href="\.\/([^"]+)">/;
const scriptPath = html.match(scriptTag)?.[1];
const stylePath = html.match(styleTag)?.[1];
if (!scriptPath || !stylePath) throw new Error('Expected the Vite entry bundle and stylesheet');

const [script, style, assets] = await Promise.all([
  readFile(`dist/${scriptPath}`, 'utf8'),
  readFile(`dist/${stylePath}`, 'utf8'),
  collectAssets('public'),
]);
const embeddedAssets = JSON.stringify(Object.fromEntries(assets)).replaceAll('<', '\\u003c');
const preview = html
  .replace(/<script id="local-preview">[^\n]*<\/script>/, '')
  .replace(scriptTag, () => `<script>window.orbitPreviewFiles = ${embeddedAssets};</script>\n<script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace(styleTag, () => `<style>${style}</style>`);

await Promise.all([
  writeFile('dist/index.html', html.replace('./dist/preview.html', './preview.html')),
  writeFile('dist/preview.html', preview),
]);
