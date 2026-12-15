'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const dir = __dirname;
const files = fs.readdirSync(dir).filter(name => name.endsWith('.test.cjs')).sort();
let failures = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, [path.join(dir, file)], { stdio: 'inherit' });
  if (result.status !== 0) failures++;
}
console.log(`\n${files.length - failures}/${files.length} tests passed`);
process.exitCode = failures ? 1 : 0;
