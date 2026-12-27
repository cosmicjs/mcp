#!/usr/bin/env node
/**
 * Propagates package.json's version to the places that must agree with it:
 *
 *   - server.json, server.agent.json, server.account.json
 *   - SERVER_VERSION in src/server.ts
 *   - .cursor-plugin/plugin.json
 *
 * Run automatically by `bun run version` after `changeset version`.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const { version } = JSON.parse(read('package.json'));
if (!version) {
  console.error('Could not read version from package.json');
  process.exit(1);
}

const changed = [];

function syncManifest(manifestPath) {
  const manifest = JSON.parse(read(manifestPath));
  let dirty = false;
  if (manifest.version !== version) {
    manifest.version = version;
    dirty = true;
  }
  for (const pkg of manifest.packages ?? []) {
    if (pkg.registryType === 'npm' && pkg.version !== version) {
      pkg.version = version;
      dirty = true;
    }
  }
  if (dirty) {
    writeFileSync(join(root, manifestPath), `${JSON.stringify(manifest, null, 2)}\n`);
    changed.push(manifestPath);
  }
}

for (const manifestPath of ['server.json', 'server.agent.json', 'server.account.json']) {
  syncManifest(manifestPath);
}

const pluginPath = '.cursor-plugin/plugin.json';
const plugin = JSON.parse(read(pluginPath));
if (plugin.version !== version) {
  plugin.version = version;
  writeFileSync(join(root, pluginPath), `${JSON.stringify(plugin, null, 2)}\n`);
  changed.push(pluginPath);
}

const serverPath = 'src/server.ts';
const serverSource = read(serverPath);
const versionPattern = /^export const SERVER_VERSION = '[^']*';$/m;
if (!versionPattern.test(serverSource)) {
  console.error(`Could not find the SERVER_VERSION declaration in ${serverPath}`);
  process.exit(1);
}
const nextServerSource = serverSource.replace(
  versionPattern,
  `export const SERVER_VERSION = '${version}';`,
);
if (nextServerSource !== serverSource) {
  writeFileSync(join(root, serverPath), nextServerSource);
  changed.push(serverPath);
}

if (changed.length === 0) {
  console.log(`Versions already in sync at ${version}`);
} else {
  console.log(`Synced ${changed.join(', ')} to ${version}`);
}
