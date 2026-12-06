import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';

const pages = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
]);
const assetTypes = new Map([
  ['obj', 'text/plain'],
  ['mtl', 'text/plain'],
  ['png', 'image/png'],
  ['webp', 'image/webp'],
]);

function resolveFile(path) {
  if (pages.has(path)) return pages.get(path);
  const module = path.match(/^\/([a-z][a-z-]*)\.js$/);
  if (module) return [`src/${module[1]}.ts`, 'application/javascript'];
  const asset = path.match(/^\/assets\/((?:models\/)?[a-z\d-]+\.(obj|mtl|png|webp))$/);
  if (asset) return [`public/${asset[1]}`, assetTypes.get(asset[2])];
  return [];
}

const port = Number(process.env.PORT ?? 5173);
createServer(async (request, response) => {
  const [file, type] = resolveFile(new URL(request.url ?? '/', 'http://localhost').pathname);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  try {
    const source = await readFile(file);
    const content = file.endsWith('.ts') ? stripTypeScriptTypes(source.toString(), {mode: 'strip'}) : source;
    response.writeHead(200, {'Content-Type': type, 'Cache-Control': 'no-store'}).end(content);
  } catch (error) {
    if (error.code === 'ENOENT') {
      response.writeHead(404).end();
      return;
    }
    console.error(error);
    response.writeHead(500).end('Ошибка сборки');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
