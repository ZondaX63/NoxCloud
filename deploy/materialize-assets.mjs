// Build-time only: keep Lovable pointer URLs working on independent hosting.
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
const origin = 'https://id-preview--1ed8ed0e-3b06-4d85-865f-9b4a22429337.lovable.app';
const output = resolve(process.argv[2] ?? 'public');
for (const name of await readdir('src/assets')) {
 if (!name.endsWith('.asset.json')) continue;
 const asset = JSON.parse(await readFile(`src/assets/${name}`, 'utf8'));
 if (!asset.url.startsWith('/__l5e/assets-v1/')) continue;
 const response = await fetch(origin + asset.url);
 if (!response.ok || response.headers.get('content-type') !== asset.content_type) throw new Error(`Asset unavailable: ${name}`);
 const bytes = new Uint8Array(await response.arrayBuffer());
 if (bytes.byteLength !== asset.size) throw new Error(`Asset size mismatch: ${name}`);
 const target = resolve(output, '.' + asset.url);
 if (!target.startsWith(output + '/')) throw new Error('Invalid asset path');
 await mkdir(dirname(target), { recursive: true }); await writeFile(target, bytes);
 console.log(`Prepared ${name}`);
}
