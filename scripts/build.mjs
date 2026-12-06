import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const imageTypes = new Map([['.png', 'image/png'], ['.webp', 'image/webp']]);

function inlineJSON(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

function dataUrl(bytes, type) {
  return `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
}

async function collectPreviewFiles(directory, prefix = './assets') {
  const files = await readdir(directory, {withFileTypes: true});
  const entries = await Promise.all(files.map(async file => {
    const path = join(directory, file.name);
    const key = `${prefix}/${file.name}`;
    if (file.isDirectory()) return collectPreviewFiles(path, key);
    const extension = file.name.slice(file.name.lastIndexOf('.'));
    const type = imageTypes.get(extension);
    if (type) return [[key, dataUrl(await readFile(path), type)]];
    if (extension === '.obj' || extension === '.mtl') return [[key, await readFile(path, 'utf8')]];
    return [];
  }));
  return entries.flat();
}

export async function build() {
  await mkdir('dist', { recursive: true });
  const [html, styles, sourceFiles, previewFiles] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('style.css', 'utf8'),
    readdir('src'),
    collectPreviewFiles('public'),
  ]);
  const modules = await Promise.all(sourceFiles.filter(file => file.endsWith('.ts')).map(async file => {
    const source = await readFile(`src/${file}`, 'utf8');
    return [file.replace(/\.ts$/, '.js'), stripTypeScriptTypes(source, {mode: 'strip'})];
  }));

  const imports = Object.fromEntries(modules.map(([file, code]) => {
    const source = code.replace(/(\bfrom\s+['"])\.\/([\w-]+\.js)(['"])/g, '$1orbit/$2$3');
    return [`orbit/${file}`, dataUrl(source, 'application/javascript')];
  }));
  const standalone = html
    .replace('  <link rel="stylesheet" href="./style.css">', () => `  <style>\n${styles}</style>`)
    .replace(/  <script id="local-preview">[^\n]+\n/, '')
    .replace('  <script type="module" src="./store.js"></script>', () => [
      `  <script>window.orbitPreviewFiles = ${inlineJSON(Object.fromEntries(previewFiles))};</script>`,
      `  <script type="importmap">${inlineJSON({imports})}</script>`,
      '  <script type="module">import "orbit/store.js";</script>',
    ].join('\n'))
    .replace('src="./assets/air.webp"', () => `src="${Object.fromEntries(previewFiles)['./assets/air.webp']}"`);

  await Promise.all([
    writeFile('dist/index.html', html.replace('./dist/preview.html', './preview.html')),
    writeFile('dist/preview.html', standalone),
    writeFile('dist/style.css', styles),
    cp('public', 'dist/assets', {recursive: true}),
    ...modules.map(([file, code]) => writeFile(`dist/${file}`, code)),
  ]);
}

await build();
