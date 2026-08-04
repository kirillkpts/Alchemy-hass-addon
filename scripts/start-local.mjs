import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const port = process.env.PORT || '4200';
const dataDir = process.env.DATA_DIR || resolve('.local-data');

process.env.PORT = port;
process.env.PUBLIC_DIR = process.env.PUBLIC_DIR || resolve('dist/browser');
process.env.DATA_DIR = dataDir;

await mkdir(dataDir, { recursive: true });

console.log(`Alchemy local server: http://127.0.0.1:${port}/#/my-bar`);
console.log(`Inventory data: ${dataDir}`);

await import('../rootfs/server.mjs');
