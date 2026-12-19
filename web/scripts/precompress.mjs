import { gzip } from "node:zlib";
import { promisify } from "node:util";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dist/", import.meta.url));
const compressible = new Set([
  ".css",
  ".html",
  ".js",
  ".json",
  ".svg",
  ".txt",
  ".webmanifest",
  ".xml",
]);
const minimumBytes = 1024;
const compress = promisify(gzip);
const inputs = files(root);

async function* files(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (entry.isFile() && compressible.has(extname(entry.name))) yield path;
  }
}

async function worker() {
  for await (const path of inputs) {
    const source = await readFile(path);
    if (source.byteLength < minimumBytes) continue;
    const compressed = await compress(source, { level: 9 });
    if (compressed.byteLength < source.byteLength) {
      await writeFile(`${path}.gz`, compressed, { mode: 0o644 });
    }
  }
}

// Bound outstanding reads and zlib buffers to the default libuv pool size.
await Promise.all(Array.from({ length: 4 }, worker));
