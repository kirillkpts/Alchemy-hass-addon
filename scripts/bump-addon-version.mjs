import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(projectRoot, 'config.yaml');
const config = await readFile(configPath, 'utf8');
const versionMatch = config.match(/^version:\s*["']?(\d+)\.(\d+)\.(\d+)["']?\s*$/m);

if (!versionMatch) {
  throw new Error('Unable to read semantic version from config.yaml');
}

const [, major, minor, patch] = versionMatch;
const nextVersion = `${major}.${minor}.${Number(patch) + 1}`;
const nextConfig = config.replace(/^version:\s*["']?(\d+)\.(\d+)\.(\d+)["']?\s*$/m, `version: "${nextVersion}"`);

await writeFile(configPath, nextConfig, 'utf8');
console.log(`Bumped config.yaml version to ${nextVersion}`);
