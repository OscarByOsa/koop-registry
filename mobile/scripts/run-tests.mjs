/**
 * Runs every tests/*.test.ts in one process.
 *
 * `node --test` forks a child process per file, which is unavailable in
 * restricted sandboxes (spawn EPERM). Importing the files directly keeps the
 * real `node:test` reporter and assertions working without any subprocess.
 *
 * Usage: node scripts/run-tests.mjs
 */
import { readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { run } from 'node:test'
import { spec } from 'node:test/reporters'

const here = dirname(fileURLToPath(import.meta.url))
const testsDir = resolve(here, '../tests')

const files = readdirSync(testsDir)
  .filter((f) => f.endsWith('.test.ts'))
  .sort()

if (!files.length) {
  console.error('no test files found in', testsDir)
  process.exit(1)
}

for (const f of files) {
  await import(pathToFileURL(join(testsDir, f)).href)
}

run({ files: [] })
  .compose(spec)
  .pipe(process.stdout)
