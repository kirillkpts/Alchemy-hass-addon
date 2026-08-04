import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const addonSlug = 'alchemy_hass_addon';
const configPath = path.join(projectRoot, 'config.yaml');
const config = await readFile(configPath, 'utf8');
const version = config.match(/^version:\s*["']?([^"'\r\n]+)["']?\s*$/m)?.[1];

if (!version) {
  throw new Error('Unable to read version from config.yaml');
}

const outputRoot = path.join(projectRoot, 'build', version);
const outputDir = path.join(outputRoot, addonSlug);

const requiredEntries = [
  '.dockerignore',
  '.postcssrc.json',
  'angular.json',
  'CHANGELOG.md',
  'config.yaml',
  'Dockerfile',
  'DOCS.md',
  'icon.png',
  'logo.png',
  'ngsw-config.json',
  'package-lock.json',
  'package.json',
  'public',
  'README.md',
  'rootfs',
  'scripts',
  'src',
  'translations',
  'tsconfig.app.json',
  'tsconfig.json',
];

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

for (const entry of requiredEntries) {
  const source = path.join(projectRoot, entry);
  if (!existsSync(source)) {
    throw new Error(`Required add-on file is missing: ${entry}`);
  }

  await cp(source, path.join(outputDir, entry), {
    recursive: true,
    errorOnExist: false,
    force: true,
  });
}

console.log(`Home Assistant add-on package written to ${path.relative(projectRoot, outputDir)}`);
